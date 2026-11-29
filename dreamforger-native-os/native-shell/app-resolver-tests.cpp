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
void check(bool ok,const char *message){if(!ok){std::cerr<<"FAIL: "<<message<<'\n';std::exit(EXIT_FAILURE);}}
QByteArray jsonFor(QString backend="flatpak",QString platform="linux",QString status="native"){
    QJsonObject compat{{"status",status}};
    if(status=="verified"||status=="mostly-working"||status=="partial")
        compat.insert("evidence",QJsonObject{{"id","evidence-2026-01"},{"testedAt","2026-11-20T12:00:00Z"},{"appVersion","1.2.3"},{"backendVersion","10.0"},{"hostProfile","x86_64-ci"},{"testSuiteVersion","1"},{"result",status=="partial"?"partial":"pass"}});
    return QJsonDocument(QJsonObject{
        {"schemaVersion",1},{"id","org.example.application"},{"name","Example Application"},
        {"platform",platform},{"backend",backend},{"architecture",QJsonArray{"x86_64"}},
        {"state","available"},{"source",QJsonObject{{"id","trusted-fedora"},{"kind","fedora"},{"uri","https://packages.example.invalid/app"}}},
        {"compatibility",compat},{"resources",QJsonObject{{"minimumRamMiB",1024},{"requiresVirtualization",false}}}
    }).toJson(QJsonDocument::Compact);
}
AppManifest parse(const QByteArray &data){AppManifest m;QString e;check(parseAppManifest(data,&m,&e),qPrintable(e));return m;}
HostCapabilities hostFor(QString backend){HostCapabilities h;h.architecture="x86_64";h.memoryMiB=16384;h.availableBackends.insert(backend);h.trustedSources.insert("trusted-fedora","https://packages.example.invalid/app");return h;}
}
int main(int argc,char **argv){
    QCoreApplication app(argc,argv);
    auto native=parse(jsonFor()); auto host=hostFor("flatpak");
    check(resolveApp(native,host).isRecommended(),"trusted native route should pass");
    auto untrusted=hostFor("flatpak");untrusted.trustedSources.clear();
    auto claimRoot=QJsonDocument::fromJson(jsonFor()).object();auto claimSource=claimRoot.value("source").toObject();claimSource.insert("signatureStatus","verified");claimRoot.insert("source",claimSource);
    auto claim=parse(QJsonDocument(claimRoot).toJson());
    check(resolveApp(claim,untrusted).decision==Decision::NeedsReview,"self-asserted signature must not establish trust");
    auto wine=parse(jsonFor("wine","windows","verified"));auto wineHost=hostFor("wine");
    check(resolveApp(wine,wineHost).decision==Decision::NeedsReview,"self-asserted compatibility evidence must not establish trust");
    wineHost.trustedEvidenceDigests.insert(wine.evidenceId,wine.evidenceDigest);
    check(resolveApp(wine,wineHost).isRecommended(),"trusted evidence should unlock verified route");
    auto changedSource=native;changedSource.sourceUri="https://attacker.invalid/forged";
    check(resolveApp(changedSource,host).decision==Decision::NeedsReview,"trusted source ID must also match exact URI");
    auto staleWine=wine;staleWine.evidenceTestedAt=QDate::currentDate().addDays(-400);
    check(resolveApp(staleWine,wineHost).decision==Decision::NeedsReview,"stale evidence must no longer be trusted");

    check(resolveApp(parse(jsonFor("wine","windows","unknown")),wineHost).decision==Decision::NeedsReview,"unknown compatibility must require review");
    check(!isValidPlatformBackend("linux","wine"),"platform/backend mismatch must be invalid");
    auto wrongArch=native;wrongArch.architectures={"aarch64"};check(resolveApp(wrongArch,host).decision==Decision::Blocked,"wrong architecture must be blocked");
    auto highRam=native;highRam.minimumRamMiB=32768;check(resolveApp(highRam,host).decision==Decision::NeedsReview,"insufficient RAM must require review");
    auto vm=native;vm.requiresVirtualization=true;check(resolveApp(vm,host).decision==Decision::Blocked,"missing virtualization must block route");
    auto missing=native;missing.backend="appimage";check(resolveApp(missing,host).decision==Decision::Blocked,"missing runtime must block route");
    auto experimental=parse(jsonFor("darling","macos","experimental"));auto darling=hostFor("darling");darling.allowExperimental=true;
    check(resolveApp(experimental,darling).decision==Decision::NeedsReview,"experimental route must remain user-reviewed");
    check(resolveApp(parse(jsonFor("wine","windows","blocked")),wineHost).decision==Decision::Blocked,"blocked route must be rejected");
    AppManifest out;QString error;
    auto bad=QJsonDocument::fromJson(jsonFor()).object();bad.insert("id","../escape");
    check(!parseAppManifest(QJsonDocument(bad).toJson(),&out,&error),"path-like IDs must be rejected");
    bad=QJsonDocument::fromJson(jsonFor()).object();bad.insert("resources",QJsonObject{{"minimumRamMiB",2000000}});
    check(!parseAppManifest(QJsonDocument(bad).toJson(),&out,&error),"unbounded RAM must be rejected");
    bad=QJsonDocument::fromJson(jsonFor("wine","windows","verified")).object();auto c=bad.value("compatibility").toObject();c.remove("evidence");bad.insert("compatibility",c);
    check(!parseAppManifest(QJsonDocument(bad).toJson(),&out,&error),"verified claim must require dated evidence");
    auto both=host;both.availableBackends.insert("rpm");auto best=resolveBestRoute({parse(jsonFor("rpm","linux","native")),native},both);
    check(best.isRecommended()&&best.backend=="flatpak","route ranking should deterministically prefer Flatpak");
    check(!detectHostCapabilities().architecture.isEmpty(),"host architecture must be detected");
    std::cout<<"DREAMFORGER app resolver tests passed.\n";return EXIT_SUCCESS;
}
