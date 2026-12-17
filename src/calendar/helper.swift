// Calendar access through EventKit, so macOS shows its normal "Allow calendars" dialog for Desk.
//   status            -> granted | denied | ask
//   ask               -> shows the dialog if it was never answered, then prints the status
//   week <from> <to>  -> JSON with calendars and events between two Unix times
import AppKit
import EventKit

let store = EKEventStore()

func status() -> String {
    switch EKEventStore.authorizationStatus(for: .event) {
    case .fullAccess: return "granted"
    case .notDetermined: return "ask"
    default: return "denied" // write-only cannot read events
    }
}

func hex(_ color: CGColor?) -> String {
    guard let color, let c = NSColor(cgColor: color)?.usingColorSpace(.sRGB) else { return "" }
    return String(format: "#%02x%02x%02x", Int(c.redComponent * 255), Int(c.greenComponent * 255), Int(c.blueComponent * 255))
}

let args = CommandLine.arguments
switch args.count > 1 ? args[1] : "" {
case "ask":
    if status() == "ask" {
        let done = DispatchSemaphore(value: 0)
        store.requestFullAccessToEvents { _, _ in done.signal() }
        done.wait()
    }
    print(status())
case "week":
    guard status() == "granted", args.count == 4, let from = Double(args[2]), let to = Double(args[3]) else {
        print("{\"status\":\"\(status())\"}")
        exit(0)
    }
    let cals = store.calendars(for: .event)
    let found = store.events(matching: store.predicateForEvents(
        withStart: Date(timeIntervalSince1970: from), end: Date(timeIntervalSince1970: to), calendars: nil))
    let out: [String: Any] = [
        "status": "granted",
        "main": store.defaultCalendarForNewEvents?.calendarIdentifier ?? "",
        "calendars": cals.map { ["id": $0.calendarIdentifier, "title": $0.title, "color": hex($0.cgColor), "store": $0.source?.title ?? ""] },
        "events": found.map { e -> [String: Any] in
            ["calendar": e.calendar.calendarIdentifier, "title": e.title ?? "", "allDay": e.isAllDay,
             "start": e.startDate.timeIntervalSince1970, "end": e.endDate.timeIntervalSince1970]
        },
    ]
    print(String(data: try! JSONSerialization.data(withJSONObject: out), encoding: .utf8)!)
default:
    print(status())
}
