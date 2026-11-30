#include "app-resolver.hpp"

#include <QApplication>
#include <QFile>
#include <QFileDialog>
#include <QFileInfo>
#include <QGuiApplication>
#include <QHash>
#include <QQmlApplicationEngine>
#include <QQmlContext>
#include <QObject>
#include <QProcess>
#include <QStringList>
#include <QUrl>

namespace {
constexpr qint64 kMaximumManifestBytes = 256 * 1024;
}

class AppLauncher final : public QObject {
    Q_OBJECT
    Q_PROPERTY(QString lastMessage READ lastMessage NOTIFY lastMessageChanged)
    Q_PROPERTY(QString hostSummary READ hostSummary CONSTANT)

public:
    explicit AppLauncher(QObject *parent = nullptr)
        : QObject(parent), m_host(Dreamforger::detectHostCapabilities()) {}

    QString lastMessage() const { return m_lastMessage; }
    QString hostSummary() const { return Dreamforger::hostCapabilitiesSummary(m_host); }

    Q_INVOKABLE bool openApp(const QString &appId) {
        // Fixed IDs map to fixed absolute system paths. QML cannot supply a path,
        // command, argument vector, working directory or environment override.
        static const QHash<QString, QString> applications{
            {"files", "/usr/bin/dolphin"},
            {"terminal", "/usr/bin/konsole"},
            {"settings", "/usr/bin/systemsettings"},
            {"software", "/usr/bin/plasma-discover"}
        };

        const auto it = applications.constFind(appId);
        if (it == applications.cend()) {
            setMessage("That application is not in the approved launcher catalogue.");
            return false;
        }

        const QFileInfo executable(it.value());
        if (!executable.exists() || !executable.isFile() || !executable.isExecutable()) {
            setMessage(QString("The approved application is not installed: %1").arg(appId));
            return false;
        }

        const bool started = QProcess::startDetached(executable.absoluteFilePath(),
                                                      QStringList{});
        setMessage(started ? QString("Launching %1").arg(appId)
                           : QString("Could not start %1").arg(appId));
        return started;
    }

    Q_INVOKABLE void inspectManifest() {
        const QString path = QFileDialog::getOpenFileName(
            nullptr, "Inspect application manifest", QString(),
            "DREAMFORGER application manifest (*.json);;JSON files (*.json)");
        if (path.isEmpty()) {
            setMessage("Manifest inspection cancelled. No files were changed.");
            return;
        }

        QFile file(path);
        if (!file.open(QIODevice::ReadOnly)) {
            setMessage("Could not read the selected manifest.");
            return;
        }

        // Read one byte beyond the limit. This also handles a file that grows
        // after QFile::size() was checked, without loading an unbounded payload.
        const QByteArray data = file.read(kMaximumManifestBytes + 1);
        if (file.error() != QFileDevice::NoError) {
            setMessage("Could not safely read the selected manifest.");
            return;
        }
        if (data.size() > kMaximumManifestBytes) {
            setMessage("Manifest rejected: files larger than 256 KiB are not accepted.");
            return;
        }

        Dreamforger::AppManifest manifest;
        QString error;
        if (!Dreamforger::parseAppManifest(data, &manifest, &error)) {
            setMessage("Manifest rejected: " + error);
            return;
        }

        const Dreamforger::AppResolution decision = Dreamforger::resolveApp(manifest, m_host);
        setMessage(QString("%1\n%2 / %3\n%4")
                       .arg(manifest.name, decision.badge, manifest.backend, decision.reason));
    }

signals:
    void lastMessageChanged();

private:
    void setMessage(const QString &message) {
        if (m_lastMessage == message) return;
        m_lastMessage = message;
        emit lastMessageChanged();
    }

    QString m_lastMessage;
    Dreamforger::HostCapabilities m_host;
};

int main(int argc, char *argv[]) {
    QApplication app(argc, argv);
    QGuiApplication::setApplicationName("DREAMFORGER");
    QGuiApplication::setOrganizationName("DREAMFORGER");

    AppLauncher launcher;
    QQmlApplicationEngine engine;
    engine.rootContext()->setContextProperty("appLauncher", &launcher);
    engine.load(QUrl(QStringLiteral("qrc:/qt/qml/Dreamforger/Main.qml")));
    if (engine.rootObjects().isEmpty()) return 1;

    // CI can exercise the real QML startup path without entering the GUI event loop.
    if (app.arguments().contains(QStringLiteral("--smoke-test"))) return 0;

    return app.exec();
}

#include "main.moc"
