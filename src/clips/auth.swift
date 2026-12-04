import Foundation
import LocalAuthentication

// Touch ID, or the Mac password if Touch ID is not available.
let context = LAContext()
context.localizedFallbackTitle = "Use Password"
var error: NSError?
guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else {
  fputs("unavailable\n", stderr)
  exit(2)
}
let wait = DispatchSemaphore(value: 0)
var allowed = false
context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Show clipboard items older than the last 50") { ok, _ in
  allowed = ok
  wait.signal()
}
wait.wait()
print(allowed ? "ok" : "no")
exit(allowed ? 0 : 1)
