cmake_minimum_required(VERSION 3.20)
project(dreamforger-shell VERSION 0.2.0 LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

find_package(Qt6 6.6 REQUIRED COMPONENTS Core Gui Widgets Qml Quick)
qt_standard_project_setup(REQUIRES 6.6)

add_library(dreamforger-app-resolver STATIC app-resolver.cpp)
target_link_libraries(dreamforger-app-resolver PUBLIC Qt6::Core)
target_include_directories(dreamforger-app-resolver PUBLIC ${CMAKE_CURRENT_SOURCE_DIR})

qt_add_executable(dreamforger-shell main.cpp)
qt_add_qml_module(dreamforger-shell URI Dreamforger VERSION 1.0 QML_FILES Main.qml)
target_link_libraries(dreamforger-shell PRIVATE dreamforger-app-resolver Qt6::Core Qt6::Gui Qt6::Widgets Qt6::Qml Qt6::Quick)
install(TARGETS dreamforger-shell RUNTIME DESTINATION bin)

include(CTest)
if(BUILD_TESTING)
    add_executable(dreamforger-app-resolver-tests app-resolver-tests.cpp)
    target_link_libraries(dreamforger-app-resolver-tests PRIVATE dreamforger-app-resolver Qt6::Core)
    add_test(NAME dreamforger-app-resolver COMMAND dreamforger-app-resolver-tests)

    # Load the compiled Qt Quick module headlessly to catch runtime QML/import errors.
    add_test(NAME dreamforger-shell-qml-smoke COMMAND dreamforger-shell --smoke-test)
    set_tests_properties(dreamforger-shell-qml-smoke PROPERTIES
        ENVIRONMENT "QT_QPA_PLATFORM=offscreen"
        TIMEOUT 20
    )
endif()
