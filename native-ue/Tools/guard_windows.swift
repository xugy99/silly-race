import AppKit
import CoreGraphics
let pid = Int(CommandLine.arguments[1]) ?? 0
let front = Int(NSWorkspace.shared.frontmostApplication?.processIdentifier ?? 0)
let windows = (CGWindowListCopyWindowInfo([.optionOnScreenOnly,.excludeDesktopElements], kCGNullWindowID) as? [[String:Any]] ?? []).filter { ($0[kCGWindowOwnerPID as String] as? Int) == pid && ($0[kCGWindowLayer as String] as? Int ?? -1) == 0 }
print("\(front == pid ? 1 : 0) \(windows.count)")
