// Gaze helper (one process, compiled once into userData/bin):
//  stdout "d x y"            on every real mouse down (training labels: you look where you click)
//  stdin  "q x y r id" ->    "a cx cy role id" of the nearest clickable UI element within r points, or "a - id".
//                            The point itself when it is already on a control (a text field keeps the caret spot).
// Coordinates are top-left global screen points. Exits when stdin closes (parent quit).
import AppKit

setvbuf(stdout, nil, _IOLBF, 0)

let system = AXUIElementCreateSystemWide()
let clickable: Set<String> = [
  "AXButton", "AXLink", "AXCheckBox", "AXRadioButton", "AXMenuItem", "AXMenuBarItem",
  "AXPopUpButton", "AXMenuButton", "AXTextField", "AXTextArea", "AXComboBox", "AXTab",
  "AXDisclosureTriangle", "AXIncrementor", "AXSlider", "AXCell", "AXRow", "AXDockItem",
]
var webEnabled = Set<pid_t>()

func attr(_ el: AXUIElement, _ name: String) -> CFTypeRef? {
  var v: CFTypeRef?
  return AXUIElementCopyAttributeValue(el, name as CFString, &v) == .success ? v : nil
}

func frame(_ el: AXUIElement) -> CGRect? {
  guard let p = attr(el, kAXPositionAttribute), let s = attr(el, kAXSizeAttribute) else { return nil }
  var pt = CGPoint.zero
  var sz = CGSize.zero
  AXValueGetValue(p as! AXValue, .cgPoint, &pt)
  AXValueGetValue(s as! AXValue, .cgSize, &sz)
  return CGRect(origin: pt, size: sz)
}

// Chrome / Electron only build their web accessibility tree when asked.
func enableWeb(_ el: AXUIElement) {
  var pid: pid_t = 0
  guard AXUIElementGetPid(el, &pid) == .success, !webEnabled.contains(pid) else { return }
  webEnabled.insert(pid)
  AXUIElementSetAttributeValue(AXUIElementCreateApplication(pid), "AXManualAccessibility" as CFString, kCFBooleanTrue)
}

// Deepest element at a point, walked up (max 4 parents) to something clickable and button-sized.
func target(_ x: Float, _ y: Float) -> (CGRect, String)? {
  var hit: AXUIElement?
  guard AXUIElementCopyElementAtPosition(system, x, y, &hit) == .success, var el = hit else { return nil }
  enableWeb(el)
  for _ in 0..<5 {
    if let role = attr(el, kAXRoleAttribute) as? String, clickable.contains(role),
       let f = frame(el), f.width > 2, f.height > 2, f.width < 700, f.height < 220 {
      return (f, role)
    }
    guard let parent = attr(el, kAXParentAttribute) else { return nil }
    el = parent as! AXUIElement
  }
  return nil
}

func nearest(_ x: Double, _ y: Double, _ r: Double) -> String {
  if let (_, role) = target(Float(x), Float(y)) { return "a \(Int(x)) \(Int(y)) \(role)" }
  var best: (d: Double, f: CGRect, role: String)?
  for ring in [r / 2, r] {
    let steps = ring == 0 ? 1 : 8
    for i in 0..<steps {
      let a = Double(i) / Double(steps) * 2 * Double.pi
      guard let (f, role) = target(Float(x + ring * cos(a)), Float(y + ring * sin(a))) else { continue }
      let d = hypot(f.midX - x, f.midY - y)
      if best == nil || d < best!.d { best = (d, f, role) }
    }
  }
  guard let b = best else { return "a -" }
  return "a \(Int(b.f.midX)) \(Int(b.f.midY)) \(b.role)"
}

var buf = ""
FileHandle.standardInput.readabilityHandler = { h in
  let data = h.availableData
  if data.isEmpty { exit(0) }
  buf += String(decoding: data, as: UTF8.self)
  while let nl = buf.firstIndex(of: "\n") {
    let parts = buf[..<nl].split(separator: " ").compactMap { Double($0) }
    buf = String(buf[buf.index(after: nl)...])
    if parts.count == 3 { print(nearest(parts[0], parts[1], parts[2])) }
    if parts.count == 4 { print("\(nearest(parts[0], parts[1], parts[2])) \(Int(parts[3]))") }
  }
}
_ = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown]) { _ in
  let p = NSEvent.mouseLocation
  let h = NSScreen.screens.first?.frame.height ?? 0
  print("d \(Int(p.x)) \(Int(h - p.y))")
}
NSApplication.shared.setActivationPolicy(.prohibited)
NSApplication.shared.run()
