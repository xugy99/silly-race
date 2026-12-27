#!/usr/bin/env python3
"""Draws the invented adverts of Cape Zephyr. Same strips as GeneratedInput/signage.png: 8 rows, row 5 holds distance boards."""
import subprocess,tempfile
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SWIFT=r'''
import AppKit
let W=4096,H=2048,S=H/8
func rgb(_ h:Int)->NSColor{NSColor(deviceRed:CGFloat(h>>16&255)/255,green:CGFloat(h>>8&255)/255,blue:CGFloat(h&255)/255,alpha:1)}
func font(_ n:String,_ s:CGFloat)->NSFont{NSFont(name:n,size:s) ?? NSFont.systemFont(ofSize:s,weight:.black)}
func text(_ s:String,_ r:NSRect,_ f:String,_ size:CGFloat,_ c:Int,_ kern:CGFloat){let a=NSAttributedString(string:s,attributes:[.font:font(f,size),.foregroundColor:rgb(c),.kern:kern]);let m=a.size();a.draw(at:NSPoint(x:r.midX-m.width/2,y:r.midY-m.height/2))}
struct Row{let name:String,font:String,size:CGFloat,back:Int,ink:Int,accent:Int,mark:Int}
func sheet(_ out:String,_ rows:[Row]){
  let rep=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:W,pixelsHigh:H,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
  NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:rep)
  for (i,r) in rows.enumerated(){let k=i<5 ? i:i+1,b=NSRect(x:0,y:H-(k+1)*S,width:W,height:S);rgb(r.back).setFill();b.fill();rgb(r.accent).setFill()
    for x in [b.minX+190,b.maxX-190]{let y=b.midY
      switch r.mark{
      case 0:for j in 0..<3{let p=NSBezierPath();p.lineWidth=16;let d=CGFloat(j)*44-44;p.move(to:NSPoint(x:x-110,y:y+d));p.curve(to:NSPoint(x:x+110,y:y+d),controlPoint1:NSPoint(x:x-35,y:y+d+60),controlPoint2:NSPoint(x:x+35,y:y+d-60));rgb(r.accent).setStroke();p.stroke()}
      case 1:let p=NSBezierPath();p.move(to:NSPoint(x:x-120,y:y-70));p.line(to:NSPoint(x:x-50,y:y+70));p.line(to:NSPoint(x:x+30,y:y+70));p.line(to:NSPoint(x:x+120,y:y-70));p.close();p.fill()
      case 2:NSBezierPath(ovalIn:NSRect(x:x-72,y:y-72,width:144,height:144)).fill();rgb(r.back).setFill();NSBezierPath(ovalIn:NSRect(x:x-20,y:y-60,width:120,height:120)).fill();rgb(r.accent).setFill()
      case 3:for j in 0..<4{NSBezierPath(rect:NSRect(x:x-100+CGFloat(j)*54,y:y-80,width:26,height:160)).fill()}
      default:let p=NSBezierPath();for j in 0..<8{let a=CGFloat(j)*CGFloat.pi/4,q=NSPoint(x:x+cos(a)*(j%2==0 ? 90:34),y:y+sin(a)*(j%2==0 ? 90:34));j==0 ? p.move(to:q):p.line(to:q)};p.close();p.fill()}}
    NSRect(x:0,y:b.minY,width:b.width,height:12).fill();text(r.name,b,r.font,r.size,r.ink,16)}
  let m=NSRect(x:0,y:H-6*S,width:W,height:S);rgb(0xf3f1ec).setFill();m.fill();for (k,s) in ["150","100","50"].enumerated(){text(s,NSRect(x:k*W/8,y:Int(m.minY),width:W/8,height:S),"HelveticaNeue-CondensedBlack",196,0x15181c,0)}
  try! rep.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:out))}
let a=CommandLine.arguments
sheet(a[1],[Row(name:"CAPE ZEPHYR",font:"Futura-CondensedExtraBold",size:190,back:0x0c3553,ink:0xf6f3ea,accent:0x45b8d6,mark:0),Row(name:"Halyard & Reef",font:"Baskerville-Bold",size:178,back:0xf4efe2,ink:0x1b3a4c,accent:0xc6472f,mark:0),Row(name:"SOLARA TYRES",font:"AvenirNextCondensed-HeavyItalic",size:196,back:0xf3b61f,ink:0x1a1a1c,accent:0x1a1a1c,mark:2),Row(name:"MARISMA",font:"GillSans-UltraBold",size:176,back:0xb5232a,ink:0xfff7ec,accent:0xfff7ec,mark:4),Row(name:"KESTREL OILS",font:"HelveticaNeue-CondensedBlack",size:192,back:0x14532f,ink:0xf2efe4,accent:0xe9b93a,mark:3),Row(name:"Porto Claro",font:"SnellRoundhand-Black",size:190,back:0x123a63,ink:0xffffff,accent:0xf0a030,mark:2),Row(name:"ATLANTIC RADIO",font:"Futura-Bold",size:166,back:0xe9e6dd,ink:0x20364a,accent:0x20364a,mark:3)])
'''
def main():
    with tempfile.TemporaryDirectory() as t:
        source=Path(t)/'signs.swift';source.write_text(SWIFT);subprocess.run(['swiftc',str(source),'-o',f'{t}/signs'],check=True);subprocess.run([f'{t}/signs',str(ROOT/'GeneratedInput/CoastSigns.png')],check=True)
if __name__=='__main__':main()
