// Draws the fictional circuit signage atlas: 8 horizontal strips, 4096x2048.
import AppKit
let width=4096,height=2048,rows=8,strip=height/rows
let rep=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:width,pixelsHigh:height,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:rep)
func rgb(_ h:Int)->NSColor{NSColor(deviceRed:CGFloat(h>>16&255)/255,green:CGFloat(h>>8&255)/255,blue:CGFloat(h&255)/255,alpha:1)}
func box(_ row:Int)->NSRect{NSRect(x:0,y:height-(row+1)*strip,width:width,height:strip)}
func text(_ s:String,_ r:NSRect,_ size:CGFloat,_ color:NSColor,_ weight:NSFont.Weight = .black,_ kern:CGFloat=6){
    let a=NSAttributedString(string:s,attributes:[.font:NSFont.systemFont(ofSize:size,weight:weight),.foregroundColor:color,.kern:kern]);let m=a.size()
    a.draw(at:NSPoint(x:r.midX-m.width/2,y:r.midY-m.height/2))
}
let strips:[(String,Int,Int,Int)]=[("LAKESIDE GRAND PRIX",0x10151b,0xf4f1ea,0xff6a13),("OCTANE",0xff6a13,0xffffff,0x10151b),("NORDSEE TIMING",0x0b2f5c,0xffffff,0x38b6e8),("ALPENGLOW",0xf1efe9,0xa3161f,0xa3161f),("TORRENT FUELS",0x0d4f3c,0xf5d547,0xf5d547)]
for (row,item) in strips.enumerated(){
    let r=box(row);rgb(item.1).setFill();r.fill();rgb(item.3).setFill()
    NSRect(x:r.minX,y:r.minY,width:r.width,height:14).fill()
    for side in [r.minX+90,r.maxX-330]{for k in 0..<3{let p=NSBezierPath();let x=side+CGFloat(k)*80;p.move(to:NSPoint(x:x,y:r.minY+52));p.line(to:NSPoint(x:x+44,y:r.minY+52));p.line(to:NSPoint(x:x+100,y:r.maxY-38));p.line(to:NSPoint(x:x+56,y:r.maxY-38));p.close();p.fill()}}
    text(item.0,r,172,rgb(item.2),.black,14)
}
let marker=box(5);rgb(0xf3f1ec).setFill();marker.fill()
for (k,s) in ["150","100","50"].enumerated(){let r=NSRect(x:marker.minX+CGFloat(k*width/8),y:marker.minY,width:CGFloat(width/8),height:marker.height);rgb(0xf3f1ec).setFill();r.fill();text(s,r,190,rgb(0x15181c),.black,0)}
for row in 6..<8{rgb(0x1a1e24).setFill();box(row).fill()}
try! rep.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:CommandLine.arguments[1]))
