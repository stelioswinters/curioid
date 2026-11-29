#include "app-resolver.hpp"

#include <QFile>
#include <QFileDialog>
#include <QApplication>
#include <QGuiApplication>
#include <QQmlApplicationEngine>
#include <QQmlContext>
#include <QObject>
#include <QProcess>
#include <QHash>
#include <QStringList>
#include <QUrl>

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
        // Fixed application IDs only. No shell, executable path or arbitrary arguments.
        static const QHash<QString, QString> applications{
            {"files", "dolphin"}, {"terminal", "konsole"},
            {"settings", "systemsettings"}, {"software", "plasma-discover"}
        };
        const auto it = applications.constFind(appId);
        if (it == applications.cend()) {
            setMessage("That application is not in the approved launcher catalogue.");
            return false;
        }
        const bool started = QProcess::startDetached(it.value(), QStringList{});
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
        if (file.size() > 256 * 1024) {
            setMessage("Manifest rejected: files larger than 256 KiB are not accepted.");
            return;
        }
        Dreamforger::AppManifest manifest;
        QString error;
        if (!Dreamforger::parseAppManifest(file.readAll(), &manifest, &error)) {
            setMessage("Manifest rejected: " + error);
            return;
        }
        const auto decision = Dreamforger::resolveApp(manifest, m_host);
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
    return app.exec();
}

#include "main.moc"
