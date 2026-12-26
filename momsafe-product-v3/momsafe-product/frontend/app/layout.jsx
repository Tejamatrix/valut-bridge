import './globals.css';
export const metadata={title:'MomSafe — Your pregnancy companion',description:'A gentle, private space for your pregnancy journey.',manifest:'/manifest.webmanifest'};
export const viewport={width:'device-width',initialScale:1,themeColor:'#fcf4f7'};
export default function RootLayout({children}){return <html lang="en"><body>{children}</body></html>}
