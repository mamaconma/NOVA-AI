using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
class Nova {
 [STAThread] static void Main() {
 const string url="https://nova-guest.error404best404.workers.dev/";
 foreach(string root in new[]{Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)}) {
 string edge=Path.Combine(root,@"Microsoft\Edge\Application\msedge.exe");
 if(File.Exists(edge)){try{Process.Start(new ProcessStartInfo(edge,"--app="+url){UseShellExecute=false});return;}catch{}}
 }
 try {Process.Start(new ProcessStartInfo(url){UseShellExecute=true});}catch{MessageBox.Show("Mở NOVA AI bằng Chrome hoặc Edge: "+url);}
 }
}