#include "app-resolver.hpp"

#include <QCryptographicHash>
#include <QDate>
#include <QDateTime>
#include <QFile>
#include <QFileInfo>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QRegularExpression>
#include <QStandardPaths>
#include <QSysInfo>
#include <QUrl>
#include <algorithm>
#include <cmath>
#include <limits>

namespace Dreamforger {
namespace {
bool fail(QString *error, const QString &message) {
    if (error) *error = message;
    return false;
}

bool in(const QString &value, const QStringList &values) {
    return values.contains(value);
}

bool onlyKeys(const QJsonObject &object, const QStringList &allowed,
              const QString &where, QString *error) {
    for (auto it = object.constBegin(); it != object.constEnd(); ++it) {
        if (!allowed.contains(it.key()))
            return fail(error, where + " contains unsupported field '" + it.key() + "'.");
    }
    return true;
}

bool optionalString(const QJsonObject &object, const QString &key, int maxLength,
                    QString *out, QString *error, const QString &where) {
    const QJsonValue value = object.value(key);
    if (value.isUndefined()) return true;
    if (!value.isString())
        return fail(error, where + "." + key + " must be a string.");
    const QString text = value.toString();
    if (text.size() > maxLength)
        return fail(error, where + "." + key + " exceeds its maximum length.");
    if (out) *out = text;
    return true;
}

bool requiredString(const QJsonObject &object, const QString &key, int maxLength,
                    QString *out, QString *error, const QString &where) {
    if (!object.contains(key))
        return fail(error, where + "." + key + " is required.");
    if (!optionalString(object, key, maxLength, out, error, where)) return false;
    if (!out || out->trimmed().isEmpty())
        return fail(error, where + "." + key + " must not be empty.");
    return true;
}

bool optionalInteger(const QJsonObject &object, const QString &key, int maximum,
                     int *out, QString *error, const QString &where) {
    const QJsonValue value = object.value(key);
    if (value.isUndefined()) return true;
    if (!value.isDouble())
        return fail(error, where + "." + key + " must be an integer.");
    const double number = value.toDouble();
    if (!std::isfinite(number) || std::floor(number) != number
        || number < 0 || number > maximum)
        return fail(error, where + "." + key + " is outside the permitted integer range.");
    if (out) *out = static_cast<int>(number);
    return true;
}

bool optionalBoolean(const QJsonObject &object, const QString &key, bool *out,
                     QString *error, const QString &where) {
    const QJsonValue value = object.value(key);
    if (value.isUndefined()) return true;
    if (!value.isBool())
        return fail(error, where + "." + key + " must be a boolean.");
    if (out) *out = value.toBool();
    return true;
}

bool validateStringArray(const QJsonObject &object, const QString &key,
                         const QStringList &allowed, int maxItems, int maxLength,
                         bool requireUnique, QString *error, const QString &where) {
    const QJsonValue value = object.value(key);
    if (value.isUndefined()) return true;
    if (!value.isArray())
        return fail(error, where + "." + key + " must be an array.");
    const QJsonArray array = value.toArray();
    if (array.size() > maxItems)
        return fail(error, where + "." + key + " contains too many entries.");
    QSet<QString> seen;
    for (const QJsonValue &item : array) {
        if (!item.isString())
            return fail(error, where + "." + key + " entries must be strings.");
        const QString text = item.toString();
        if (text.size() > maxLength)
            return fail(error, where + "." + key + " contains an oversized entry.");
        if (!allowed.isEmpty() && !allowed.contains(text))
            return fail(error, where + "." + key + " contains an unsupported value.");
        if (requireUnique && seen.contains(text))
            return fail(error, where + "." + key + " entries must be unique.");
        seen.insert(text);
    }
    return true;
}

AppResolution resultFor(const AppManifest &m, Decision d,
                        const QString &badge, const QString &reason) {
    return {d, m.id, m.name, m.backend, badge, reason};
}

int compatRank(const QString &status) {
    if (status == "NATIVE") return 0;
    if (status == "VERIFIED") return 1;
    if (status == "MOSTLY WORKING") return 2;
    return 3;
}

int backendRank(const QString &backend) {
    static const QStringList order{
        "flatpak", "rpm", "appimage", "toolbox", "wine", "proton",
        "windows-vm", "darling", "mac-companion", "qemu-vm", "web"
    };
    const int rank = order.indexOf(backend);
    return rank < 0 ? order.size() : rank;
}

int hostRamMiB() {
    QFile file("/proc/meminfo");
    if (!file.open(QIODevice::ReadOnly | QIODevice::Text)) return 0;
    while (!file.atEnd()) {
        const QByteArray line = file.readLine();
        if (!line.startsWith("MemTotal:")) continue;
        const QList<QByteArray> parts = line.simplified().split(' ');
        bool ok = false;
        const qlonglong kib = parts.value(1).toLongLong(&ok);
        if (!ok || kib <= 0) return 0;
        return static_cast<int>(std::min<qlonglong>(kib / 1024,
                                                     std::numeric_limits<int>::max()));
    }
    return 0;
}

void detectExecutable(HostCapabilities *host, const QString &backend,
                      const QString &program) {
    if (!QStandardPaths::findExecutable(program).isEmpty())
        host->availableBackends.insert(backend);
}

bool parseSource(const QJsonValue &value, AppManifest *manifest, QString *error) {
    if (value.isUndefined()) return true;
    if (!value.isObject()) return fail(error, "source must be an object.");
    const QJsonObject source = value.toObject();
    if (!onlyKeys(source, {"id", "kind", "uri", "sha256", "signatureStatus"},
                  "source", error)) return false;
    if (source.contains("id")) {
        if (!requiredString(source, "id", 128, &manifest->sourceId, error, "source"))
            return false;
        if (!QRegularExpression("^[a-z0-9][a-z0-9._-]{1,127}$")
                 .match(manifest->sourceId).hasMatch())
            return fail(error, "source.id has an invalid format.");
    }
    if (source.contains("uri")
        && !requiredString(source, "uri", 4096, &manifest->sourceUri, error, "source"))
        return false;

    const QString kind = source.value("kind").toString();
    if (!source.value("kind").isUndefined()
        && (!source.value("kind").isString()
            || !in(kind, {"flathub", "fedora", "publisher", "local-file",
                          "user-media", "companion", "curioid", "other"})))
        return fail(error, "source.kind contains an unsupported value.");

    QString sha256;
    if (!optionalString(source, "sha256", 64, &sha256, error, "source")) return false;
    if (source.contains("sha256")
        && !QRegularExpression("^[a-f0-9]{64}$").match(sha256).hasMatch())
        return fail(error, "source.sha256 must be a lowercase SHA-256 digest.");

    QString signatureStatus;
    if (!optionalString(source, "signatureStatus", 32, &signatureStatus, error, "source"))
        return false;
    if (source.contains("signatureStatus")
        && !in(signatureStatus, {"verified", "unsigned", "invalid", "unknown",
                                 "not-applicable"}))
        return fail(error, "source.signatureStatus contains an unsupported value.");

    if (!manifest->sourceUri.isEmpty()) {
        const QUrl uri(manifest->sourceUri, QUrl::StrictMode);
        if (!uri.isValid() || uri.isRelative()
            || !in(uri.scheme().toLower(), {"https", "file"}))
            return fail(error, "source.uri must be an absolute HTTPS or file URI.");
        if (uri.scheme().compare("https", Qt::CaseInsensitive) == 0
            && (uri.host().isEmpty() || !uri.userName().isEmpty() || !uri.password().isEmpty()))
            return fail(error, "HTTPS source URIs require a host and must not embed credentials.");
        if (uri.scheme().compare("file", Qt::CaseInsensitive) == 0
            && uri.path().isEmpty())
            return fail(error, "File source URIs must identify a path.");
    }
    return true;
}

bool parseResources(const QJsonValue &value, AppManifest *manifest, QString *error) {
    if (value.isUndefined()) return true;
    if (!value.isObject()) return fail(error, "resources must be an object.");
    const QJsonObject resources = value.toObject();
    if (!onlyKeys(resources, {"minimumRamMiB", "minimumDiskMiB",
                              "requiresVirtualization", "minimumGpuApi"},
                  "resources", error)) return false;
    if (!optionalInteger(resources, "minimumRamMiB", 1048576,
                         &manifest->minimumRamMiB, error, "resources")
        || !optionalInteger(resources, "minimumDiskMiB", 104857600,
                            &manifest->minimumDiskMiB, error, "resources")
        || !optionalBoolean(resources, "requiresVirtualization",
                            &manifest->requiresVirtualization, error, "resources")
        || !optionalString(resources, "minimumGpuApi", 80,
                           &manifest->minimumGpuApi, error, "resources"))
        return false;
    if (resources.contains("minimumGpuApi")
        && manifest->minimumGpuApi.trimmed().isEmpty())
        return fail(error, "resources.minimumGpuApi must not be empty when declared.");
    return true;
}

bool parseRuntime(const QJsonValue &value, QString *error) {
    if (value.isUndefined()) return true;
    if (!value.isObject()) return fail(error, "runtime must be an object.");
    const QJsonObject runtime = value.toObject();
    if (!onlyKeys(runtime, {"name", "version", "prefixId", "vmId"},
                  "runtime", error)) return false;
    for (const QString &key : {"name", "version", "prefixId", "vmId"}) {
        if (!optionalString(runtime, key, key == "name" ? 120 : 160,
                            nullptr, error, "runtime")) return false;
    }
    return true;
}

bool parseEvidence(const QJsonValue &value, AppManifest *manifest, QString *error) {
    if (!value.isObject()) return fail(error, "compatibility.evidence must be an object.");
    const QJsonObject evidence = value.toObject();
    if (!onlyKeys(evidence, {"id", "testedAt", "appVersion", "backendVersion",
                             "hostProfile", "testSuiteVersion", "result"},
                  "compatibility.evidence", error)) return false;

    QString testedAt, hostProfile, testSuiteVersion;
    if (!requiredString(evidence, "id", 160, &manifest->evidenceId, error,
                        "compatibility.evidence")
        || !requiredString(evidence, "testedAt", 64, &testedAt, error,
                           "compatibility.evidence")
        || !requiredString(evidence, "appVersion", 100, &manifest->evidenceAppVersion,
                           error, "compatibility.evidence")
        || !requiredString(evidence, "backendVersion", 100,
                           &manifest->evidenceBackendVersion, error,
                           "compatibility.evidence")
        || !requiredString(evidence, "hostProfile", 300, &hostProfile, error,
                           "compatibility.evidence")
        || !requiredString(evidence, "testSuiteVersion", 100, &testSuiteVersion,
                           error, "compatibility.evidence")
        || !requiredString(evidence, "result", 16, &manifest->evidenceResult,
                           error, "compatibility.evidence"))
        return false;

    static const QRegularExpression timezoneSuffix(R"((?:Z|[+-]\d{2}:?\d{2})$)");
    const QDateTime tested = QDateTime::fromString(testedAt, Qt::ISODate);
    if (!testedAt.contains('T') || !timezoneSuffix.match(testedAt).hasMatch()
        || !tested.isValid())
        return fail(error, "compatibility.evidence.testedAt must be a valid ISO-8601 date-time with a timezone.");
    manifest->evidenceTestedAt = tested.date();

    if (manifest->evidenceId.size() < 8)
        return fail(error, "compatibility.evidence.id is too short.");
    if (!in(manifest->evidenceResult, {"pass", "partial", "fail"}))
        return fail(error, "compatibility.evidence.result contains an unsupported value.");

    manifest->evidenceDigest = QString::fromLatin1(QCryptographicHash::hash(
        QJsonDocument(evidence).toJson(QJsonDocument::Compact),
        QCryptographicHash::Sha256).toHex());
    return true;
}

bool parseCompatibility(const QJsonValue &value, AppManifest *manifest,
                        QString *error) {
    if (value.isUndefined()) return true;
    if (!value.isObject()) return fail(error, "compatibility must be an object.");
    const QJsonObject compatibility = value.toObject();
    if (!onlyKeys(compatibility, {"status", "testedOn", "knownIssues", "evidence"},
                  "compatibility", error)) return false;

    if (!optionalString(compatibility, "status", 32, &manifest->compatibility,
                        error, "compatibility")) return false;
    if (compatibility.contains("status") && manifest->compatibility.isEmpty())
        return fail(error, "compatibility.status must not be empty.");
    if (!compatibility.contains("status")) manifest->compatibility = "unknown";
    if (!in(manifest->compatibility, {"native", "verified", "mostly-working",
                                     "partial", "experimental", "blocked", "unknown"}))
        return fail(error, "Unknown compatibility status.");

    if (!validateStringArray(compatibility, "testedOn", {}, 100, 300, false,
                             error, "compatibility")
        || !validateStringArray(compatibility, "knownIssues", {}, 100, 1000, false,
                                error, "compatibility"))
        return false;

    const QJsonValue evidence = compatibility.value("evidence");
    const bool evidenceRequired = in(manifest->compatibility,
                                     {"verified", "mostly-working", "partial"});
    if (evidenceRequired && evidence.isUndefined())
        return fail(error, "Compatibility claims require complete dated evidence.");
    if (!evidence.isUndefined() && !parseEvidence(evidence, manifest, error))
        return false;

    if (evidenceRequired) {
        if (!manifest->version.isEmpty()
            && manifest->evidenceAppVersion != manifest->version)
            return fail(error, "Compatibility evidence app version does not match the manifest version.");
        if (in(manifest->compatibility, {"verified", "mostly-working"})
            && manifest->evidenceResult != "pass")
            return fail(error, "Verified/mostly-working status requires a passing test result.");
        if (manifest->compatibility == "partial"
            && manifest->evidenceResult != "partial")
            return fail(error, "Partial status requires a partial test result.");
    }
    return true;
}
} // namespace

bool isValidPlatformBackend(const QString &platform, const QString &backend) {
    if (platform == "linux")
        return in(backend, {"flatpak", "rpm", "appimage", "toolbox"});
    if (platform == "windows")
        return in(backend, {"wine", "proton", "windows-vm"});
    if (platform == "macos")
        return in(backend, {"darling", "mac-companion"});
    if (platform == "web") return backend == "web";
    if (platform == "vm") return in(backend, {"qemu-vm", "windows-vm"});
    return false;
}

bool parseAppManifest(const QByteArray &json, AppManifest *out, QString *error) {
    if (!out) return fail(error, "No output object supplied.");
    QJsonParseError parseError;
    const QJsonDocument document = QJsonDocument::fromJson(json, &parseError);
    if (parseError.error != QJsonParseError::NoError || !document.isObject())
        return fail(error, "Invalid JSON manifest.");

    const QJsonObject root = document.object();
    if (!onlyKeys(root, {"schemaVersion", "id", "name", "summary", "publisher",
                         "version", "architecture", "platform", "backend", "source",
                         "runtime", "resources", "state", "compatibility",
                         "permissions", "fileAssociations", "userDataPolicy"},
                  "manifest", error)) return false;

    const QJsonValue schemaVersion = root.value("schemaVersion");
    if (!schemaVersion.isDouble() || schemaVersion.toDouble() != 1.0)
        return fail(error, "Unsupported manifest schema version.");

    AppManifest manifest;
    if (!requiredString(root, "id", 128, &manifest.id, error, "manifest")
        || !requiredString(root, "name", 120, &manifest.name, error, "manifest")
        || !requiredString(root, "platform", 16, &manifest.platform, error, "manifest")
        || !requiredString(root, "backend", 24, &manifest.backend, error, "manifest")
        || !requiredString(root, "state", 24, &manifest.state, error, "manifest"))
        return false;

    static const QRegularExpression idPattern("^[a-z0-9][a-z0-9._-]{2,127}$");
    if (!idPattern.match(manifest.id).hasMatch())
        return fail(error, "Malformed application ID.");
    if (!in(manifest.platform, {"linux", "windows", "macos", "web", "vm", "other"}))
        return fail(error, "Unknown target platform.");
    if (!in(manifest.backend, {"flatpak", "rpm", "appimage", "toolbox", "wine",
                               "proton", "windows-vm", "darling", "mac-companion",
                               "qemu-vm", "web"}))
        return fail(error, "Unknown backend.");
    if (!in(manifest.state, {"available", "installed", "updating", "failed",
                             "disabled", "experimental", "unsupported"}))
        return fail(error, "Unknown application state.");
    if (!isValidPlatformBackend(manifest.platform, manifest.backend))
        return fail(error, "Backend does not match target platform.");

    if (!optionalString(root, "version", 100, &manifest.version, error, "manifest")
        || !optionalString(root, "summary", 500, nullptr, error, "manifest")
        || !optionalString(root, "publisher", 160, nullptr, error, "manifest"))
        return false;

    const QJsonValue architecture = root.value("architecture");
    if (!architecture.isUndefined()) {
        if (!architecture.isArray())
            return fail(error, "architecture must be an array.");
        QSet<QString> seen;
        for (const QJsonValue &entry : architecture.toArray()) {
            if (!entry.isString()
                || !in(entry.toString(), {"x86_64", "aarch64", "i686", "universal", "unknown"}))
                return fail(error, "Unsupported architecture label.");
            const QString arch = entry.toString();
            if (seen.contains(arch))
                return fail(error, "architecture entries must be unique.");
            seen.insert(arch);
            manifest.architectures.append(arch);
        }
    }

    if (!parseSource(root.value("source"), &manifest, error)
        || !parseRuntime(root.value("runtime"), error)
        || !parseResources(root.value("resources"), &manifest, error)
        || !parseCompatibility(root.value("compatibility"), &manifest, error))
        return false;

    const QStringList permissions{
        "files-selected", "files-home", "network", "audio-input", "audio-output",
        "camera", "microphone", "usb", "bluetooth", "gpu", "printing",
        "notifications", "clipboard", "virtualization", "system-package-install"
    };
    if (!validateStringArray(root, "permissions", permissions, 15, 64, true,
                             error, "manifest")
        || !validateStringArray(root, "fileAssociations", {}, 256, 128, true,
                                error, "manifest"))
        return false;

    if (root.contains("userDataPolicy")) {
        const QJsonValue value = root.value("userDataPolicy");
        if (!value.isString()
            || !in(value.toString(), {"preserve", "remove-on-uninstall", "ask-on-uninstall"}))
            return fail(error, "userDataPolicy contains an unsupported value.");
    }

    *out = manifest;
    if (error) error->clear();
    return true;
}

AppResolution resolveApp(const AppManifest &manifest, const HostCapabilities &host) {
    if (!isValidPlatformBackend(manifest.platform, manifest.backend))
        return resultFor(manifest, Decision::Blocked, "INVALID ROUTE",
                         "Backend does not match target platform.");
    if (!in(manifest.state, {"available", "installed", "experimental"}))
        return resultFor(manifest, Decision::Blocked, "UNAVAILABLE",
                         "Application state is " + manifest.state + ".");

    if (manifest.platform != "web"
        && !manifest.architectures.contains("universal")) {
        if (manifest.architectures.isEmpty())
            return resultFor(manifest, Decision::NeedsReview, "ARCHITECTURE UNKNOWN",
                             "The manifest does not declare supported CPU architectures.");
        if (host.architecture.isEmpty() || host.architecture == "unknown")
            return resultFor(manifest, Decision::NeedsReview, "ARCHITECTURE UNKNOWN",
                             "The host CPU architecture could not be detected.");
        if (!manifest.architectures.contains(host.architecture)) {
            if (manifest.architectures.contains("unknown"))
                return resultFor(manifest, Decision::NeedsReview, "ARCHITECTURE UNKNOWN",
                                 "The manifest includes an unknown architecture and does not prove support for this host.");
            return resultFor(manifest, Decision::Blocked, "ARCHITECTURE MISMATCH",
                             "No declared support for host architecture " + host.architecture + ".");
        }
    }

    if (!host.availableBackends.contains(manifest.backend))
        return resultFor(manifest, Decision::Blocked, "RUNTIME MISSING",
                         "Required runtime " + manifest.backend + " is not detected.");

    if (manifest.minimumRamMiB > 0) {
        if (host.memoryMiB <= 0)
            return resultFor(manifest, Decision::NeedsReview, "RAM UNKNOWN",
                             "The application declares a RAM requirement, but available host memory could not be measured.");
        if (host.memoryMiB < manifest.minimumRamMiB)
            return resultFor(manifest, Decision::NeedsReview, "MORE MEMORY REQUIRED",
                             "Requires " + QString::number(manifest.minimumRamMiB)
                             + " MiB; host reports " + QString::number(host.memoryMiB) + " MiB.");
    }

    // Requirements that need destination-aware storage and GPU-driver probes must not
    // be silently treated as satisfied. These probes are intentionally not guessed.
    if (manifest.minimumDiskMiB > 0)
        return resultFor(manifest, Decision::NeedsReview, "STORAGE NOT VERIFIED",
                         "The required free space is known, but the selected install destination has not been measured.");
    if (!manifest.minimumGpuApi.isEmpty())
        return resultFor(manifest, Decision::NeedsReview, "GPU REQUIREMENT NOT VERIFIED",
                         "The manifest requires " + manifest.minimumGpuApi
                         + "; GPU API and driver capability probing is not implemented yet.");

    if (manifest.requiresVirtualization && !host.virtualizationAvailable)
        return resultFor(manifest, Decision::Blocked, "VIRTUALIZATION UNAVAILABLE",
                         "Requires hardware virtualization and accessible KVM.");

    // Imported JSON cannot assert its own trust. Trusted IDs come from host verifiers only.
    if (manifest.sourceId.isEmpty() || manifest.sourceUri.isEmpty()
        || host.trustedSources.value(manifest.sourceId) != manifest.sourceUri)
        return resultFor(manifest, Decision::NeedsReview, "SOURCE NOT VERIFIED",
                         "Source ID and exact URI are not in the host trusted-source registry. Manifest signature claims are not proof.");

    if (manifest.compatibility == "blocked")
        return resultFor(manifest, Decision::Blocked, "KNOWN BLOCKER",
                         "The manifest declares a compatibility blocker; this route is not recommended.");
    if (manifest.compatibility == "unknown")
        return resultFor(manifest, Decision::NeedsReview, "UNTESTED",
                         "No verified compatibility result exists.");
    if (manifest.compatibility == "native" && manifest.platform != "linux")
        return resultFor(manifest, Decision::Blocked, "INVALID CLAIM",
                         "Native status is only valid for Linux applications on Linux.");

    if (in(manifest.compatibility, {"verified", "mostly-working", "partial"})) {
        if (manifest.evidenceId.isEmpty()
            || host.trustedEvidenceDigests.value(manifest.evidenceId) != manifest.evidenceDigest)
            return resultFor(manifest, Decision::NeedsReview, "EVIDENCE NOT VERIFIED",
                             "Evidence bytes do not match an independently trusted compatibility record.");
        const qint64 ageDays = manifest.evidenceTestedAt.daysTo(QDate::currentDate());
        if (ageDays < 0 || ageDays > 365)
            return resultFor(manifest, Decision::NeedsReview, "STALE COMPATIBILITY",
                             "Compatibility evidence is future-dated or older than 365 days and must be retested.");
    }

    if (manifest.compatibility == "partial" || manifest.compatibility == "experimental"
        || manifest.state == "experimental")
        return resultFor(manifest, Decision::NeedsReview, "EXPERIMENTAL",
                         "This route requires deliberate user review and is never automatically recommended.");
    if (!in(manifest.compatibility, {"native", "verified", "mostly-working"}))
        return resultFor(manifest, Decision::NeedsReview, "REVIEW REQUIRED",
                         "No automatic compatibility decision is available.");

    const QString badge = manifest.compatibility == "native" ? "NATIVE"
                        : manifest.compatibility == "verified" ? "VERIFIED"
                        : "MOSTLY WORKING";
    return resultFor(manifest, Decision::Recommended, badge,
                     "Runtime, architecture, resources, source and compatibility evidence satisfy policy. No package was installed or executed.");
}

AppResolution resolveBestRoute(const QVector<AppManifest> &manifests,
                               const HostCapabilities &host) {
    QVector<AppResolution> ready;
    QVector<AppResolution> review;
    for (const AppManifest &manifest : manifests) {
        const AppResolution result = resolveApp(manifest, host);
        if (result.isRecommended()) ready.append(result);
        else if (result.decision == Decision::NeedsReview) review.append(result);
    }

    const auto less = [](const AppResolution &a, const AppResolution &b) {
        const int aCompatibility = compatRank(a.badge);
        const int bCompatibility = compatRank(b.badge);
        return aCompatibility == bCompatibility
            ? backendRank(a.backend) < backendRank(b.backend)
            : aCompatibility < bCompatibility;
    };
    std::sort(ready.begin(), ready.end(), less);
    std::sort(review.begin(), review.end(), less);
    if (!ready.isEmpty()) return ready.first();
    if (!review.isEmpty()) return review.first();

    AppResolution none;
    none.badge = "NO COMPATIBLE ROUTE";
    none.reason = "No candidate matched detected runtimes and declared requirements.";
    return none;
}

HostCapabilities detectHostCapabilities() {
    HostCapabilities host;
    host.architecture = QSysInfo::currentCpuArchitecture().toLower();
    if (host.architecture == "amd64") host.architecture = "x86_64";
    if (host.architecture == "arm64") host.architecture = "aarch64";
    if (host.architecture == "i386" || host.architecture == "i686")
        host.architecture = "i686";
    host.memoryMiB = hostRamMiB();

    detectExecutable(&host, "flatpak", "flatpak");
    detectExecutable(&host, "rpm", "rpm");
    detectExecutable(&host, "toolbox", "toolbox");
    if (!host.availableBackends.contains("toolbox"))
        detectExecutable(&host, "toolbox", "distrobox");
    detectExecutable(&host, "wine", "wine");
    detectExecutable(&host, "proton", "proton");
    detectExecutable(&host, "darling", "darling");

    const bool qemu = !QStandardPaths::findExecutable("qemu-system-x86_64").isEmpty();
    const QFileInfo kvm("/dev/kvm");
    host.virtualizationAvailable = qemu && kvm.exists()
        && kvm.isReadable() && kvm.isWritable();
    if (host.virtualizationAvailable) {
        host.availableBackends.insert("windows-vm");
        host.availableBackends.insert("qemu-vm");
    }

    // Trusted source/evidence sets remain empty until independent verifiers are implemented.
    return host;
}

QString hostCapabilitiesSummary(const HostCapabilities &host) {
    QStringList backends = host.availableBackends.values();
    backends.sort();
    const QString ram = host.memoryMiB > 0
        ? QString::number(host.memoryMiB / 1024.0, 'f', 1) + " GiB RAM"
        : "RAM unknown";
    return host.architecture + " · " + ram + " · "
        + (backends.isEmpty() ? "no managed runtimes detected" : backends.join(", "));
}
} // namespace Dreamforger
