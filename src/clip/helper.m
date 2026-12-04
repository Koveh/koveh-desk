// Clipboard helper for Koveh Desk.
//   helper watch          one JSON line per pasteboard change: {"count":N,"types":[...],"app":"..."}
//   helper auth <reason>  macOS dialog: Touch ID, or the Mac password as fallback. Exit 0 = passed.
// Build: clang -O2 -fobjc-arc -framework AppKit -framework LocalAuthentication helper.m -o helper
#import <AppKit/AppKit.h>
#import <LocalAuthentication/LocalAuthentication.h>

static int watch(void) {
  NSPasteboard *pb = [NSPasteboard generalPasteboard];
  NSInteger last = pb.changeCount;
  setvbuf(stdout, NULL, _IOLBF, 0);
  while (1) {
    @autoreleasepool {
      // Desk quit: stdout closed, stop instead of polling forever.
      if (getppid() == 1) return 0;
      NSInteger now = pb.changeCount;
      if (now != last) {
        last = now;
        NSArray *types = pb.types ?: @[];
        NSString *app = [NSWorkspace sharedWorkspace].frontmostApplication.bundleURL.path ?: @"";
        NSData *json = [NSJSONSerialization dataWithJSONObject:@{@"count": @(now), @"types": types, @"app": app}
                                                       options:0 error:nil];
        if (json) {
          fwrite(json.bytes, 1, json.length, stdout);
          fputc('\n', stdout);
          if (ferror(stdout)) return 0;
        }
      }
    }
    usleep(400 * 1000);
  }
}

static int auth(NSString *reason) {
  LAContext *ctx = [[LAContext alloc] init];
  NSError *err = nil;
  // DeviceOwnerAuthentication: Touch ID, with "Use Password" for the Mac login password.
  if (![ctx canEvaluatePolicy:LAPolicyDeviceOwnerAuthentication error:&err]) {
    fprintf(stderr, "unavailable: %s\n", err.localizedDescription.UTF8String);
    return 3;
  }
  __block int code = 1;
  dispatch_semaphore_t done = dispatch_semaphore_create(0);
  [ctx evaluatePolicy:LAPolicyDeviceOwnerAuthentication
      localizedReason:reason
                reply:^(BOOL ok, NSError *e) {
                  code = ok ? 0 : (e.code == LAErrorUserCancel || e.code == LAErrorAppCancel || e.code == LAErrorSystemCancel ? 2 : 1);
                  if (!ok) fprintf(stderr, "%s\n", e.localizedDescription.UTF8String);
                  dispatch_semaphore_signal(done);
                }];
  dispatch_semaphore_wait(done, DISPATCH_TIME_FOREVER);
  return code;
}

int main(int argc, const char **argv) {
  @autoreleasepool {
    if (argc >= 2 && strcmp(argv[1], "watch") == 0) return watch();
    if (argc >= 2 && strcmp(argv[1], "auth") == 0) {
      NSString *reason = argc >= 3 ? [NSString stringWithUTF8String:argv[2]] : @"open older clipboard history";
      return auth(reason);
    }
    fprintf(stderr, "usage: helper watch | helper auth <reason>\n");
    return 64;
  }
}
