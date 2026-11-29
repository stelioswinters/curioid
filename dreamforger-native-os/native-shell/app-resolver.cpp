#include "app-resolver.hpp"
#include <QDate>
#include <QCryptographicHash>
#include <QFile>
#include <QFileInfo>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QRegularExpression>
#include <QStandardPaths>
#include <QSysInfo>
#include <algorithm>

namespace Dreamforger {
namespace {
bool fail(QString *error, const QString &message) { if (error) *error = message; return false; }
bool in(const QString &value, const QStringList &values) { return values.contains(value); }
AppResolution resultFor(const AppManifest &m, Decision d, const QString &badge, const QString &reason) {
    return {d, m.id, m.name, m.backend, badge, reason};
}
int compatRank(const QString &s) {
    if (s == "NATIVE") return 0;
    if (s == "VERIFIED") return 1;
    if (s == "MOSTLY WORKING") return 2;
    return 3;
}
int backendRank(const QString &s) {
    static const QStringList order{"flatpak","rpm","appimage","toolbox","wine","proton","windows-vm","darling","mac-companion","qemu-vm","web"};
    const int n = order.indexOf(s); return n < 0 ? order.size() : n;
}
int hostRamMiB() {
    QFile f("/proc/meminfo");
    if (!f.open(QIODevice::ReadOnly | QIODevice::Text)) return 0;
    while (!f.atEnd()) {
        const QByteArray line = f.readLine();
        if (!line.startsWith("MemTotal:")) continue;
        const auto parts = line.simplified().split(' ');
        bool ok = false;
        const qlonglong kib = parts.value(1).toLongLong(&ok);
        return ok && kib > 0 ? static_cast<int>(std::min<qlonglong>(kib / 1024, 2147483647)) : 0;
    }
    return 0;
}
void detectExecutable(HostCapabilities *h, const QString &backend, const QString &program) {
    if (!QStandardPaths::findExecutable(program).isEmpty()) h->availableBackends.insert(backend);
}
}
bool isValidPlatformBackend(const QString &p, const QString &b) {
    if (p == "linux") return in(b, {"flatpak","rpm","appimage","toolbox"});
    if (p == "windows") return in(b, {"wine","proton","windows-vm"});
    if (p == "macos") return in(b, {"darling","mac-companion"});
    if (p == "web") return b == "web";
    if (p == "vm") return in(b, {"qemu-vm","windows-vm"});
    return false;
}
bool parseAppManifest(const QByteArray &json, AppManifest *out, QString *error) {
    if (!out) return fail(error, "No output object supplied.");
    QJsonParseError pe;
    const auto doc = QJsonDocument::fromJson(json, &pe);
    if (pe.error != QJsonParseError::NoError || !doc.isObject()) return fail(error, "Invalid JSON manifest.");
    const auto root = doc.object();
    if (root.value("schemaVersion").toInt(-1) != 1) return fail(error, "Unsupported manifest schema version.");
    AppManifest m;
    m.id = root.value("id").toString(); m.name = root.value("name").toString();
    m.version = root.value("version").toString();
    m.platform = root.value("platform").toString(); m.backend = root.value("backend").toString();
    m.state = root.value("state").toString();
    static const QRegularExpression idRe("^[a-z0-9][a-z0-9._-]{2,127}$");
    if (!idRe.match(m.id).hasMatch()) return fail(error, "Malformed application ID.");
    if (m.name.trimmed().isEmpty() || m.name.size() > 120) return fail(error, "Missing or oversized application name.");
    if (!in(m.platform, {"linux","windows","macos","web","vm","other"})) return fail(error, "Unknown target platform.");
    if (!in(m.backend, {"flatpak","rpm","appimage","toolbox","wine","proton","windows-vm","darling","mac-companion","qemu-vm","web"})) return fail(error, "Unknown backend.");
    if (!in(m.state, {"available","installed","updating","failed","disabled","experimental","unsupported"})) return fail(error, "Unknown application state.");
    const auto arch = root.value("architecture");
    if (!arch.isUndefined()) {
        if (!arch.isArray()) return fail(error, "Architecture must be an array.");
        for (const auto &v : arch.toArray()) {
            if (!v.isString() || !in(v.toString(), {"x86_64","aarch64","i686","universal","unknown"})) return fail(error, "Unsupported architecture label.");
            m.architectures.append(v.toString());
        }
        m.architectures.removeDuplicates();
    }
    const auto resources = root.value("resources").toObject();
    m.minimumRamMiB = resources.value("minimumRamMiB").toInt(0);
    m.requiresVirtualization = resources.value("requiresVirtualization").toBool(false);
    if (m.minimumRamMiB < 0 || m.minimumRamMiB > 1048576) return fail(error, "Invalid minimum RAM requirement.");
    const auto source = root.value("source").toObject();
    m.sourceId = source.value("id").toString().trimmed();
    m.sourceUri = source.value("uri").toString().trimmed();
    const auto compatibility = root.value("compatibility").toObject();
    m.compatibility = compatibility.value("status").toString("unknown");
    if (!in(m.compatibility, {"native","verified","mostly-working","partial","experimental","blocked","unknown"})) return fail(error, "Unknown compatibility status.");
    const auto evidence = compatibility.value("evidence").toObject();
    m.evidenceId = evidence.value("id").toString().trimmed();
    m.evidenceTestedAt = QDate::fromString(evidence.value("testedAt").toString().left(10), Qt::ISODate);
    m.evidenceAppVersion = evidence.value("appVersion").toString();
    m.evidenceBackendVersion = evidence.value("backendVersion").toString();
    m.evidenceResult = evidence.value("result").toString();
    if (in(m.compatibility, {"verified","mostly-working","partial"})) {
        if (m.evidenceId.isEmpty() || !m.evidenceTestedAt.isValid()
            || m.evidenceAppVersion.isEmpty() || m.evidenceBackendVersion.isEmpty()
            || evidence.value("hostProfile").toString().isEmpty()
            || evidence.value("testSuiteVersion").toString().isEmpty()
            || !in(m.evidenceResult, {"pass","partial","fail"}))
            return fail(error, "Compatibility claims require complete dated evidence.");
        if (m.version.size() && m.evidenceAppVersion != m.version)
            return fail(error, "Compatibility evidence app version does not match the manifest version.");
        if ((m.compatibility == "verified" || m.compatibility == "mostly-working") && m.evidenceResult != "pass")
            return fail(error, "Verified/mostly-working status requires a passing test result.");
        if (m.compatibility == "partial" && m.evidenceResult != "partial")
            return fail(error, "Partial status requires a partial test result.");
        m.evidenceDigest = QString::fromLatin1(QCryptographicHash::hash(
            QJsonDocument(evidence).toJson(QJsonDocument::Compact), QCryptographicHash::Sha256).toHex());
    }
    if (!isValidPlatformBackend(m.platform, m.backend)) return fail(error, "Backend does not match target platform.");
    *out = m; if (error) error->clear(); return true;
}
AppResolution resolveApp(const AppManifest &m, const HostCapabilities &h) {
    if (!isValidPlatformBackend(m.platform, m.backend)) return resultFor(m,Decision::Blocked,"INVALID ROUTE","Backend does not match target platform.");
    if (!in(m.state, {"available","installed","experimental"})) return resultFor(m,Decision::Blocked,"UNAVAILABLE","Application state is " + m.state + ".");
    if (!m.architectures.isEmpty() && !m.architectures.contains("universal") && !m.architectures.contains(h.architecture))
        return resultFor(m,Decision::Blocked,"ARCHITECTURE MISMATCH","No declared support for host architecture " + h.architecture + ".");
    if (!h.availableBackends.contains(m.backend)) return resultFor(m,Decision::Blocked,"RUNTIME MISSING","Required runtime " + m.backend + " is not detected.");
    if (m.minimumRamMiB > 0 && h.memoryMiB > 0 && h.memoryMiB < m.minimumRamMiB)
        return resultFor(m,Decision::NeedsReview,"MORE MEMORY REQUIRED","Requires " + QString::number(m.minimumRamMiB) + " MiB; host reports " + QString::number(h.memoryMiB) + " MiB.");
    if (m.requiresVirtualization && !h.virtualizationAvailable)
        return resultFor(m,Decision::Blocked,"VIRTUALIZATION UNAVAILABLE","Requires hardware virtualization and accessible KVM.");
    // Imported JSON cannot assert its own trust. Trusted IDs come from host verifiers only.
    if (m.sourceId.isEmpty() || m.sourceUri.isEmpty() || h.trustedSources.value(m.sourceId) != m.sourceUri)
        return resultFor(m,Decision::NeedsReview,"SOURCE NOT VERIFIED","Source ID and exact URI are not in the host trusted-source registry. Manifest signature claims are not proof.");
    if (m.compatibility == "blocked") return resultFor(m,Decision::Blocked,"KNOWN BLOCKER","Trusted or untrusted manifest declares a compatibility blocker; route is not recommended.");
    if (m.compatibility == "unknown") return resultFor(m,Decision::NeedsReview,"UNTESTED","No verified compatibility result exists.");
    if (m.compatibility == "native" && m.platform != "linux")
        return resultFor(m,Decision::Blocked,"INVALID CLAIM","Native status is only valid for Linux applications on Linux.");
    if (in(m.compatibility, {"verified","mostly-working","partial"})) {
        if (m.evidenceId.isEmpty() || h.trustedEvidenceDigests.value(m.evidenceId) != m.evidenceDigest)
            return resultFor(m,Decision::NeedsReview,"EVIDENCE NOT VERIFIED","Evidence bytes do not match an independently trusted compatibility record.");
        const qint64 ageDays = m.evidenceTestedAt.daysTo(QDate::currentDate());
        if (ageDays < -1 || ageDays > 365)
            return resultFor(m,Decision::NeedsReview,"STALE COMPATIBILITY","Compatibility evidence is future-dated or older than 365 days and must be retested.");
    }
    if (m.compatibility == "partial" || m.compatibility == "experimental" || m.state == "experimental")
        return resultFor(m,Decision::NeedsReview,"EXPERIMENTAL","This route requires deliberate user review and is never automatically recommended.");
    if (!in(m.compatibility, {"native","verified","mostly-working"}))
        return resultFor(m,Decision::NeedsReview,"REVIEW REQUIRED","No automatic compatibility decision is available.");
    const QString badge = m.compatibility == "native" ? "NATIVE" : m.compatibility == "verified" ? "VERIFIED" : "MOSTLY WORKING";
    return resultFor(m,Decision::Recommended,badge,"Runtime, architecture, resources, source and compatibility evidence satisfy policy. No package was installed or executed.");
}
AppResolution resolveBestRoute(const QVector<AppManifest> &apps, const HostCapabilities &host) {
    QVector<AppResolution> ready, review;
    for (const auto &app : apps) {
        const auto r = resolveApp(app, host);
        if (r.isRecommended()) ready.append(r);
        else if (r.decision == Decision::NeedsReview) review.append(r);
    }
    auto less = [](const AppResolution &a, const AppResolution &b) {
        const int ac = compatRank(a.badge), bc = compatRank(b.badge);
        return ac == bc ? backendRank(a.backend) < backendRank(b.backend) : ac < bc;
    };
    std::sort(ready.begin(), ready.end(), less); std::sort(review.begin(), review.end(), less);
    if (!ready.isEmpty()) return ready.first();
    if (!review.isEmpty()) return review.first();
    AppResolution none; none.badge = "NO COMPATIBLE ROUTE";
    none.reason = "No candidate matched detected runtimes and declared requirements."; return none;
}
HostCapabilities detectHostCapabilities() {
    HostCapabilities h;
    h.architecture = QSysInfo::currentCpuArchitecture().toLower();
    if (h.architecture == "amd64") h.architecture = "x86_64";
    if (h.architecture == "arm64") h.architecture = "aarch64";
    h.memoryMiB = hostRamMiB();
    detectExecutable(&h,"flatpak","flatpak"); detectExecutable(&h,"rpm","rpm");
    detectExecutable(&h,"toolbox","toolbox");
    if (!h.availableBackends.contains("toolbox")) detectExecutable(&h,"toolbox","distrobox");
    detectExecutable(&h,"wine","wine"); detectExecutable(&h,"proton","proton"); detectExecutable(&h,"darling","darling");
    const bool qemu = !QStandardPaths::findExecutable("qemu-system-x86_64").isEmpty();
    const QFileInfo kvm("/dev/kvm");
    h.virtualizationAvailable = qemu && kvm.exists() && kvm.isReadable() && kvm.isWritable();
    if (h.virtualizationAvailable) { h.availableBackends.insert("windows-vm"); h.availableBackends.insert("qemu-vm"); }
    // Trusted source/evidence sets remain empty until independent verifiers are implemented.
    return h;
}
QString hostCapabilitiesSummary(const HostCapabilities &h) {
    QStringList backends = h.availableBackends.values(); backends.sort();
    const QString ram = h.memoryMiB > 0 ? QString::number(h.memoryMiB / 1024.0,'f',1) + " GiB RAM" : "RAM unknown";
    return h.architecture + " · " + ram + " · " + (backends.isEmpty() ? "no managed runtimes detected" : backends.join(", "));
}
} // namespace Dreamforger
