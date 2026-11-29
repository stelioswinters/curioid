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
public:
    explicit AppLauncher(QObject *parent = nullptr) : QObject(parent) {}
    QString lastMessage() const { return m_lastMessage; }

    Q_INVOKABLE bool openApp(const QString &appId) {
        // Deliberately allowlist application IDs. Never accept executable paths,
        // shell fragments, arbitrary arguments, or commands from QML/web content.
        static const QHash<QString, QString> applications{
            {"files", "dolphin"},
            {"terminal", "konsole"},
            {"settings", "systemsettings"},
            {"software", "plasma-discover"}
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

signals:
    void lastMessageChanged();
private:
    void setMessage(const QString &message) {
        if (m_lastMessage == message) return;
        m_lastMessage = message;
        emit lastMessageChanged();
    }
    QString m_lastMessage;
};

int main(int argc, char *argv[]) {
    QGuiApplication app(argc, argv);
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
