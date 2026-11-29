#include "app-resolver.hpp"

#include <QCoreApplication>
#include <QDate>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <cstdlib>
#include <iostream>

using namespace Dreamforger;
namespace {
void check(bool ok, const char *message) {
    if (!ok) {
        std::cerr << "FAIL: " << message << '\n';
        std::exit(EXIT_FAILURE);
    }
}

QByteArray jsonFor(QString backend = "flatpak", QString platform = "linux",
                   QString status = "native") {
    QJsonObject compatibility{{"status", status}};
    const QString recentTestDate =
        QDate::currentDate().addDays(-7).toString(Qt::ISODate) + "T12:00:00Z";
    if (status == "verified" || status == "mostly-working" || status == "partial") {
        compatibility.insert("evidence", QJsonObject{
            {"id", "evidence-dynamic-test-fixture"},
            {"testedAt", recentTestDate},
            {"appVersion", "1.2.3"},
            {"backendVersion", "10.0"},
            {"hostProfile", "x86_64-ci"},
            {"testSuiteVersion", "1"},
            {"result", status == "partial" ? "partial" : "pass"}
        });
    }
    return QJsonDocument(QJsonObject{
        {"schemaVersion", 1},
        {"id", "org.example.application"},
        {"name", "Example Application"},
        {"version", "1.2.3"},
        {"platform", platform},
        {"backend", backend},
        {"architecture", QJsonArray{"x86_64"}},
        {"state", "available"},
        {"source", QJsonObject{
            {"id", "trusted-fedora"},
            {"kind", "fedora"},
            {"uri", "https://packages.example.invalid/app"},
            {"signatureStatus", "unknown"}
        }},
        {"compatibility", compatibility},
        {"resources", QJsonObject{
            {"minimumRamMiB", 1024},
            {"requiresVirtualization", false}
        }}
    }).toJson(QJsonDocument::Compact);
}

AppManifest parse(const QByteArray &data) {
    AppManifest manifest;
    QString error;
    check(parseAppManifest(data, &manifest, &error), qPrintable(error));
    return manifest;
}

HostCapabilities hostFor(const QString &backend) {
    HostCapabilities host;
    host.architecture = "x86_64";
    host.memoryMiB = 16384;
    host.availableBackends.insert(backend);
    host.trustedSources.insert("trusted-fedora",
                               "https://packages.example.invalid/app");
    return host;
}

QJsonObject rootFor(const QByteArray &json) {
    return QJsonDocument::fromJson(json).object();
}

void rejects(const QJsonObject &root, const char *message) {
    AppManifest output;
    QString error;
    check(!parseAppManifest(QJsonDocument(root).toJson(), &output, &error), message);
    check(!error.isEmpty(), "parser rejection should explain why input failed");
}
}

int main(int argc, char **argv) {
    QCoreApplication app(argc, argv);
    const AppManifest native = parse(jsonFor());
    HostCapabilities host = hostFor("flatpak");
    check(resolveApp(native, host).isRecommended(),
          "trusted native route should pass");

    HostCapabilities untrusted = hostFor("flatpak");
    untrusted.trustedSources.clear();
    QJsonObject claimRoot = rootFor(jsonFor());
    QJsonObject claimSource = claimRoot.value("source").toObject();
    claimSource.insert("signatureStatus", "verified");
    claimRoot.insert("source", claimSource);
    const AppManifest claim = parse(QJsonDocument(claimRoot).toJson());
    check(resolveApp(claim, untrusted).decision == Decision::NeedsReview,
          "self-asserted signature must not establish trust");

    const AppManifest wine = parse(jsonFor("wine", "windows", "verified"));
    HostCapabilities wineHost = hostFor("wine");
    check(resolveApp(wine, wineHost).decision == Decision::NeedsReview,
          "self-asserted compatibility evidence must not establish trust");
    wineHost.trustedEvidenceDigests.insert(wine.evidenceId, wine.evidenceDigest);
    check(resolveApp(wine, wineHost).isRecommended(),
          "trusted evidence should unlock verified route");

    AppManifest changedSource = native;
    changedSource.sourceUri = "https://attacker.invalid/forged";
    check(resolveApp(changedSource, host).decision == Decision::NeedsReview,
          "trusted source ID must also match exact URI");
    AppManifest staleWine = wine;
    staleWine.evidenceTestedAt = QDate::currentDate().addDays(-400);
    check(resolveApp(staleWine, wineHost).decision == Decision::NeedsReview,
          "stale evidence must no longer be trusted");
    AppManifest futureWine = wine;
    futureWine.evidenceTestedAt = QDate::currentDate().addDays(1);
    check(resolveApp(futureWine, wineHost).decision == Decision::NeedsReview,
          "future-dated evidence must not be trusted");

    check(resolveApp(parse(jsonFor("wine", "windows", "unknown")), wineHost).decision
              == Decision::NeedsReview,
          "unknown compatibility must require review");
    check(!isValidPlatformBackend("linux", "wine"),
          "platform/backend mismatch must be invalid");

    AppManifest wrongArch = native;
    wrongArch.architectures = {"aarch64"};
    check(resolveApp(wrongArch, host).decision == Decision::Blocked,
          "known wrong architecture must be blocked");
    HostCapabilities unknownArchitecture = host;
    unknownArchitecture.architecture.clear();
    check(resolveApp(native, unknownArchitecture).decision == Decision::NeedsReview,
          "unknown host architecture must require review");
    AppManifest noDeclaredArchitecture = native;
    noDeclaredArchitecture.architectures.clear();
    check(resolveApp(noDeclaredArchitecture, host).decision == Decision::NeedsReview,
          "missing manifest architecture must require review");
    AppManifest unknownDeclaredArchitecture = native;
    unknownDeclaredArchitecture.architectures = {"unknown"};
    check(resolveApp(unknownDeclaredArchitecture, host).decision == Decision::NeedsReview,
          "unknown manifest architecture must require review");

    AppManifest highRam = native;
    highRam.minimumRamMiB = 32768;
    check(resolveApp(highRam, host).decision == Decision::NeedsReview,
          "insufficient RAM must require review");
    HostCapabilities unknownRam = host;
    unknownRam.memoryMiB = 0;
    check(resolveApp(native, unknownRam).decision == Decision::NeedsReview,
          "unknown RAM must not bypass a declared minimum");

    AppManifest disk = native;
    disk.minimumDiskMiB = 4096;
    check(resolveApp(disk, host).decision == Decision::NeedsReview,
          "unmeasured install-target storage must require review");
    AppManifest gpu = native;
    gpu.minimumGpuApi = "Vulkan 1.3";
    check(resolveApp(gpu, host).decision == Decision::NeedsReview,
          "unverified GPU API requirements must require review");

    AppManifest virtualized = native;
    virtualized.requiresVirtualization = true;
    check(resolveApp(virtualized, host).decision == Decision::Blocked,
          "missing virtualization must block route");
    AppManifest missingRuntime = native;
    missingRuntime.backend = "appimage";
    check(resolveApp(missingRuntime, host).decision == Decision::Blocked,
          "missing runtime must block route");
    const AppManifest experimental = parse(jsonFor("darling", "macos", "experimental"));
    HostCapabilities darling = hostFor("darling");
    darling.allowExperimental = true;
    check(resolveApp(experimental, darling).decision == Decision::NeedsReview,
          "experimental route must remain user-reviewed even when the flag is set");
    check(resolveApp(parse(jsonFor("wine", "windows", "blocked")), wineHost).decision
              == Decision::Blocked,
          "blocked route must be rejected");

    QJsonObject bad = rootFor(jsonFor());
    bad.insert("id", "../escape");
    rejects(bad, "path-like IDs must be rejected");

    bad = rootFor(jsonFor());
    bad.insert("schemaVersion", "1");
    rejects(bad, "string schema versions must be rejected");

    bad = rootFor(jsonFor());
    bad.insert("resources", "unrestricted");
    rejects(bad, "non-object resources must be rejected");

    bad = rootFor(jsonFor());
    bad.insert("resources", QJsonObject{{"minimumRamMiB", "1024"}});
    rejects(bad, "string RAM requirements must be rejected");

    bad = rootFor(jsonFor());
    bad.insert("resources", QJsonObject{{"minimumRamMiB", 1024.5}});
    rejects(bad, "fractional RAM requirements must be rejected");

    bad = rootFor(jsonFor());
    bad.insert("resources", QJsonObject{{"requiresVirtualization", "false"}});
    rejects(bad, "string virtualization flags must be rejected");

    bad = rootFor(jsonFor());
    bad.insert("resources", QJsonObject{{"unreviewedRequirement", true}});
    rejects(bad, "unknown resource fields must be rejected");

    bad = rootFor(jsonFor());
    bad.insert("architecture", QJsonArray{"x86_64", "x86_64"});
    rejects(bad, "duplicate architecture entries must be rejected");

    bad = rootFor(jsonFor());
    bad.insert("unreviewedField", true);
    rejects(bad, "unknown root fields must be rejected");

    bad = rootFor(jsonFor());
    bad.insert("source", QJsonArray{});
    rejects(bad, "non-object source declarations must be rejected");

    bad = rootFor(jsonFor());
    QJsonObject source = bad.value("source").toObject();
    source.insert("uri", "http://packages.example.invalid/app");
    bad.insert("source", source);
    rejects(bad, "insecure HTTP source URLs must be rejected");

    bad = rootFor(jsonFor());
    source = bad.value("source").toObject();
    source.insert("uri", "/etc/passwd");
    bad.insert("source", source);
    rejects(bad, "relative source paths must be rejected");

    bad = rootFor(jsonFor());
    source = bad.value("source").toObject();
    source.insert("signatureStatus", true);
    bad.insert("source", source);
    rejects(bad, "typed signature claims must be rejected");

    bad = rootFor(jsonFor());
    bad.insert("compatibility", QJsonArray{});
    rejects(bad, "non-object compatibility declarations must be rejected");

    bad = rootFor(jsonFor("wine", "windows", "verified"));
    QJsonObject compatibility = bad.value("compatibility").toObject();
    QJsonObject evidence = compatibility.value("evidence").toObject();
    evidence.insert("testedAt", "2026-11-20");
    compatibility.insert("evidence", evidence);
    bad.insert("compatibility", compatibility);
    rejects(bad, "date-only evidence timestamps must be rejected");

    bad = rootFor(jsonFor("wine", "windows", "verified"));
    compatibility = bad.value("compatibility").toObject();
    compatibility.remove("evidence");
    bad.insert("compatibility", compatibility);
    rejects(bad, "verified claims must require dated evidence");

    bad = rootFor(jsonFor("wine", "windows", "verified"));
    compatibility = bad.value("compatibility").toObject();
    evidence = compatibility.value("evidence").toObject();
    evidence.insert("result", "partial");
    compatibility.insert("evidence", evidence);
    bad.insert("compatibility", compatibility);
    rejects(bad, "verified claims must require a passing evidence result");

    AppManifest bestA = parse(jsonFor("rpm", "linux", "native"));
    AppManifest bestB = native;
    HostCapabilities both = host;
    both.availableBackends.insert("rpm");
    const AppResolution best = resolveBestRoute({bestA, bestB}, both);
    check(best.isRecommended() && best.backend == "flatpak",
          "route ranking should deterministically prefer Flatpak");

    check(!detectHostCapabilities().architecture.isEmpty(),
          "host architecture must be detected");
    check(!hostCapabilitiesSummary(host).isEmpty(),
          "host capability summary must be readable");
    std::cout << "DREAMFORGER app resolver tests passed.\n";
    return EXIT_SUCCESS;
}
