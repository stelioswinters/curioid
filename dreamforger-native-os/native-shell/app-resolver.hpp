#pragma once
#include <QByteArray>
#include <QDate>
#include <QHash>
#include <QSet>
#include <QString>
#include <QStringList>
#include <QVector>

namespace Dreamforger {
struct AppManifest {
    QString id, name, version, platform, backend, state, compatibility, sourceId, sourceUri, evidenceId, evidenceDigest, evidenceAppVersion, evidenceBackendVersion, evidenceResult;
    QString minimumGpuApi;
    QDate evidenceTestedAt;
    QStringList architectures;
    int minimumRamMiB = 0;
    int minimumDiskMiB = 0;
    bool requiresVirtualization = false;
};
struct HostCapabilities {
    QString architecture;
    int memoryMiB = 0;
    QSet<QString> availableBackends;
    QHash<QString, QString> trustedSources;
    QHash<QString, QString> trustedEvidenceDigests;
    bool virtualizationAvailable = false;
    bool allowExperimental = false;
};
enum class Decision { Recommended, NeedsReview, Blocked };
struct AppResolution {
    Decision decision = Decision::Blocked;
    QString appId, appName, backend, badge, reason;
    bool isRecommended() const { return decision == Decision::Recommended; }
};
bool parseAppManifest(const QByteArray &json, AppManifest *manifest, QString *error = nullptr);
bool isValidPlatformBackend(const QString &platform, const QString &backend);
AppResolution resolveApp(const AppManifest &manifest, const HostCapabilities &host);
AppResolution resolveBestRoute(const QVector<AppManifest> &manifests, const HostCapabilities &host);
HostCapabilities detectHostCapabilities();
QString hostCapabilitiesSummary(const HostCapabilities &host);
} // namespace Dreamforger
