import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

ApplicationWindow {
    id: root
    width: 1100
    height: 720
    minimumWidth: 760
    minimumHeight: 540
    visible: true
    title: "DREAMFORGER"
    color: "#10121b"

    property color panel: "#1a1e2b"
    property color accent: "#b9f45a"
    property color muted: "#a7aec0"

    ColumnLayout {
        anchors.fill: parent
        spacing: 0

        Rectangle {
            Layout.fillWidth: true
            Layout.preferredHeight: 54
            color: "#171b27"
            RowLayout {
                anchors.fill: parent
                anchors.leftMargin: 22
                anchors.rightMargin: 22
                Label { text: "DREAMFORGER"; color: root.accent; font.bold: true; font.pixelSize: 18 }
                Label { text: "  /  YOUR SPACE"; color: root.muted; font.pixelSize: 11 }
                Item { Layout.fillWidth: true }
                Label { text: "NATIVE DESKTOP PREVIEW"; color: root.muted; font.pixelSize: 10 }
            }
        }

        RowLayout {
            Layout.fillWidth: true
            Layout.fillHeight: true
            spacing: 0

            Rectangle {
                Layout.preferredWidth: 218
                Layout.fillHeight: true
                color: "#141824"
                ColumnLayout {
                    anchors.fill: parent
                    anchors.margins: 18
                    spacing: 12
                    Label { text: "WORKSPACES"; color: root.muted; font.pixelSize: 10; font.bold: true }
                    Repeater {
                        model: ["Home", "Creative Studio", "Development", "Library"]
                        delegate: Button {
                            Layout.fillWidth: true
                            text: modelData
                            flat: true
                            contentItem: Label { text: modelData; color: index === 0 ? root.accent : "#e8ebf3"; verticalAlignment: Text.AlignVCenter }
                        }
                    }
                    Item { Layout.fillHeight: true }
                    Label { text: "ONE DESKTOP. MANY WORLDS."; color: root.muted; font.pixelSize: 9; wrapMode: Text.WordWrap; Layout.fillWidth: true }
                }
            }

            ScrollView {
                Layout.fillWidth: true
                Layout.fillHeight: true
                clip: true
                ColumnLayout {
                    width: parent.width
                    spacing: 22
                    anchors.margins: 30

                    ColumnLayout {
                        Layout.fillWidth: true
                        Label { text: "Welcome back."; color: "white"; font.pixelSize: 34; font.weight: Font.DemiBold }
                        Label { text: "Your applications, files and creative worlds in one place."; color: root.muted; font.pixelSize: 14 }
                    }

                    Label { text: "QUICK LAUNCH"; color: root.muted; font.pixelSize: 11; font.bold: true }
                    GridLayout {
                        Layout.fillWidth: true
                        columns: 2
                        rowSpacing: 12
                        columnSpacing: 12
                        Repeater {
                            model: [
                                {id:"files", name:"Files", detail:"Browse drives and folders", glyph:"▤"},
                                {id:"terminal", name:"Terminal", detail:"Your full native command line", glyph:">_"},
                                {id:"settings", name:"Settings", detail:"Hardware, desktop and privacy", glyph:"⚙"},
                                {id:"software", name:"App Centre", detail:"Discover and manage applications", glyph:"✣"}
                            ]
                            delegate: Button {
                                Layout.fillWidth: true
                                Layout.preferredHeight: 112
                                onClicked: appLauncher.openApp(modelData.id)
                                background: Rectangle {
                                    radius: 14
                                    color: parent.down ? "#30394b" : "#1d2332"
                                    border.color: parent.hovered ? root.accent : "#343b4e"
                                }
                                contentItem: RowLayout {
                                    spacing: 14
                                    Label { text: modelData.glyph; color: root.accent; font.pixelSize: 27; Layout.preferredWidth: 38; horizontalAlignment: Text.AlignHCenter }
                                    ColumnLayout {
                                        spacing: 5
                                        Label { text: modelData.name; color: "white"; font.pixelSize: 16; font.bold: true }
                                        Label { text: modelData.detail; color: root.muted; font.pixelSize: 11; wrapMode: Text.WordWrap }
                                    }
                                }
                            }
                        }
                    }
                    Rectangle {
                        Layout.fillWidth: true
                        radius: 14
                        color: "#171d2a"
                        border.color: "#30394b"
                        implicitHeight: compatibilityColumn.implicitHeight + 36
                        ColumnLayout {
                            id: compatibilityColumn
                            anchors.fill: parent
                            anchors.margins: 18
                            spacing: 9
                            Label { text: "APP COMPATIBILITY LAB"; color: root.accent; font.pixelSize: 11; font.bold: true }
                            Label { text: "DEVICE / " + appLauncher.hostSummary; color: root.muted; font.pixelSize: 10; wrapMode: Text.WordWrap; Layout.fillWidth: true }
                            Label {
                                text: "Check architecture, installed runtimes, memory, virtualization, source trust and compatibility evidence before choosing a backend."
                                color: root.muted
                                wrapMode: Text.WordWrap
                                Layout.fillWidth: true
                            }
                            Button { text: "INSPECT APPLICATION MANIFEST"; onClicked: appLauncher.inspectManifest() }
                            Label { text: appLauncher.lastMessage; color: "#e8ebf3"; wrapMode: Text.WordWrap; Layout.fillWidth: true }
                            Label { text: "ANALYSIS ONLY · NO DOWNLOAD OR EXECUTION"; color: root.muted; font.pixelSize: 9 }
                        }
                    }

                    Rectangle {
                        Layout.fillWidth: true
                        radius: 14
                        color: "#171d2a"
                        border.color: "#30394b"
                        implicitHeight: 118
                        Column {
                            anchors.fill: parent
                            anchors.margins: 18
                            spacing: 7
                            Label { text: "A connected creative ecosystem"; color: "white"; font.pixelSize: 16; font.bold: true }
                            Label { text: "CURIOID projects, native applications and your files will share one permission-aware workspace. This preview is the first native shell milestone, not the finished desktop."; color: root.muted; wrapMode: Text.WordWrap; width: parent.width }
                        }
                    }
                }
            }
        }
    }
}
