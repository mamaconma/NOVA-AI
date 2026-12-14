import UIKit
import WebKit
@main final class AppDelegate: UIResponder, UIApplicationDelegate {
 var window:UIWindow?
 func application(_ application:UIApplication,didFinishLaunchingWithOptions options:[UIApplication.LaunchOptionsKey:Any]?=nil)->Bool {
  let w=UIWindow(frame:UIScreen.main.bounds);w.rootViewController=NovaController();w.makeKeyAndVisible();window=w;return true
 }
}
final class NovaController:UIViewController,WKNavigationDelegate,WKUIDelegate {
 let home=URL(string:"https://nova-guest.error404best404.workers.dev/")!
 var web:WKWebView!
 override func viewDidLoad(){super.viewDidLoad();view.backgroundColor=UIColor(red:0.047,green:0.047,blue:0.082,alpha:1)
  let cfg=WKWebViewConfiguration();cfg.websiteDataStore = .default();cfg.preferences.javaScriptCanOpenWindowsAutomatically=false
  web=WKWebView(frame:.zero,configuration:cfg);web.navigationDelegate=self;web.uiDelegate=self;web.allowsBackForwardNavigationGestures=true;web.isOpaque=false;web.translatesAutoresizingMaskIntoConstraints=false;view.addSubview(web)
  NSLayoutConstraint.activate([web.leadingAnchor.constraint(equalTo:view.leadingAnchor),web.trailingAnchor.constraint(equalTo:view.trailingAnchor),web.topAnchor.constraint(equalTo:view.safeAreaLayoutGuide.topAnchor),web.bottomAnchor.constraint(equalTo:view.safeAreaLayoutGuide.bottomAnchor)])
  web.load(URLRequest(url:home))
 }
 func trusted(_ url:URL)->Bool{guard url.scheme=="https",let h=url.host else{return false};return h==home.host || h.hasSuffix(".cloudflareaccess.com")}
 func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void){guard let u=action.request.url else{decisionHandler(.cancel);return};if trusted(u){decisionHandler(.allow)}else{if u.scheme=="https"{UIApplication.shared.open(u)};decisionHandler(.cancel)}}
 func webView(_ webView:WKWebView,createWebViewWith configuration:WKWebViewConfiguration,for action:WKNavigationAction,windowFeatures:WKWindowFeatures)->WKWebView?{if let u=action.request.url{if trusted(u){webView.load(action.request)}else if u.scheme=="https"{UIApplication.shared.open(u)}};return nil}
 func webView(_ webView:WKWebView,runJavaScriptAlertPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping()->Void){let a=UIAlertController(title:"NOVA AI",message:message,preferredStyle:.alert);a.addAction(UIAlertAction(title:"OK",style:.default){_ in completionHandler()});present(a,animated:true)}
 func webView(_ webView:WKWebView,runJavaScriptConfirmPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping(Bool)->Void){let a=UIAlertController(title:"NOVA AI",message:message,preferredStyle:.alert);a.addAction(UIAlertAction(title:"Hủy",style:.cancel){_ in completionHandler(false)});a.addAction(UIAlertAction(title:"Xác nhận",style:.default){_ in completionHandler(true)});present(a,animated:true)}
}
