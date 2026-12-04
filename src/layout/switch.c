/* Instant input-source switch for Koveh Desk.

   `once`  toggles the keyboard layout and exits.
   `list`  prints the current layout, then the others.
   `watch` takes ⌃Space: Apple's own shortcut waits on a menu, this calls the
           input source directly and swallows the key so the menu never opens.
*/
#include <Carbon/Carbon.h>
#include <CoreGraphics/CoreGraphics.h>
#include <stdio.h>
#include <string.h>

static void print_cf(CFStringRef s) {
  char buf[256];
  if (s && CFStringGetCString(s, buf, sizeof buf, kCFStringEncodingUTF8)) fputs(buf, stdout);
}

static CFStringRef source_id(TISInputSourceRef src) {
  return (CFStringRef)TISGetInputSourceProperty(src, kTISPropertyInputSourceID);
}

static CFStringRef source_name(TISInputSourceRef src) {
  return (CFStringRef)TISGetInputSourceProperty(src, kTISPropertyLocalizedName);
}

static int enabled_keyboards(TISInputSourceRef *out, int cap, int *current) {
  TISInputSourceRef now = TISCopyCurrentKeyboardInputSource();
  CFStringRef now_id = now ? source_id(now) : NULL;
  const void *keys[] = {kTISPropertyInputSourceCategory};
  const void *vals[] = {kTISCategoryKeyboardInputSource};
  CFDictionaryRef filter = CFDictionaryCreate(NULL, keys, vals, 1, &kCFTypeDictionaryKeyCallBacks, &kCFTypeDictionaryValueCallBacks);
  CFArrayRef list = TISCreateInputSourceList(filter, false);
  CFRelease(filter);
  int n = 0;
  *current = -1;
  if (list) {
    CFIndex count = CFArrayGetCount(list);
    for (CFIndex i = 0; i < count && n < cap; i++) {
      TISInputSourceRef src = (TISInputSourceRef)CFArrayGetValueAtIndex(list, i);
      CFBooleanRef selectable = (CFBooleanRef)TISGetInputSourceProperty(src, kTISPropertyInputSourceIsEnabled);
      if (selectable != kCFBooleanTrue) continue;
      out[n] = (TISInputSourceRef)CFRetain(src);
      CFStringRef id = source_id(src);
      if (now_id && id && CFStringCompare(now_id, id, 0) == kCFCompareEqualTo) *current = n;
      n++;
    }
    CFRelease(list);
  }
  if (now) CFRelease(now);
  return n;
}

static void toggle(void) {
  TISInputSourceRef sources[32];
  int current = -1;
  int n = enabled_keyboards(sources, 32, &current);
  if (n < 2) {
    for (int i = 0; i < n; i++) CFRelease(sources[i]);
    return;
  }
  int next = (current + 1) % n;
  if (current < 0) next = 0;
  TISSelectInputSource(sources[next]);
  print_cf(source_name(sources[next]));
  fputc('\n', stdout);
  fflush(stdout);
  for (int i = 0; i < n; i++) CFRelease(sources[i]);
}

static CFMachPortRef g_port;

static CGEventRef on_key(CGEventTapProxy proxy, CGEventType type, CGEventRef event, void *ref) {
  (void)proxy;
  (void)ref;
  if (type == kCGEventTapDisabledByTimeout || type == kCGEventTapDisabledByUserInput) {
    if (g_port) CGEventTapEnable(g_port, true);
    return event;
  }
  if (type != kCGEventKeyDown) return event;
  CGEventFlags mods = CGEventGetFlags(event) & (kCGEventFlagMaskControl | kCGEventFlagMaskCommand | kCGEventFlagMaskAlternate | kCGEventFlagMaskShift);
  int64_t key = CGEventGetIntegerValueField(event, kCGKeyboardEventKeycode);
  int64_t repeat = CGEventGetIntegerValueField(event, kCGKeyboardEventAutorepeat);
  /* Space, Control held, nothing else. Swallow it so the system menu never opens. */
  if (key == 49 && mods == kCGEventFlagMaskControl && !repeat) {
    toggle();
    return NULL;
  }
  return event;
}

static int watch_live(void) {
  CGEventMask mask = CGEventMaskBit(kCGEventKeyDown);
  g_port = CGEventTapCreate(kCGSessionEventTap, kCGHeadInsertEventTap, kCGEventTapOptionDefault, mask, on_key, NULL);
  if (!g_port) {
    fputs("tap denied\n", stdout);
    fflush(stdout);
    return 1;
  }
  CFRunLoopSourceRef source = CFMachPortCreateRunLoopSource(NULL, g_port, 0);
  CFRunLoopAddSource(CFRunLoopGetCurrent(), source, kCFRunLoopCommonModes);
  CGEventTapEnable(g_port, true);
  fputs("tap ok\n", stdout);
  fflush(stdout);
  CFRunLoopRun();
  return 0;
}

static void list(void) {
  TISInputSourceRef sources[32];
  int current = -1;
  int n = enabled_keyboards(sources, 32, &current);
  if (current >= 0) {
    fputs("current\t", stdout);
    print_cf(source_name(sources[current]));
    fputc('\n', stdout);
  }
  for (int i = 0; i < n; i++) {
    print_cf(source_name(sources[i]));
    fputc('\n', stdout);
    CFRelease(sources[i]);
  }
}

int main(int argc, char **argv) {
  const char *cmd = argc > 1 ? argv[1] : "watch";
  if (strcmp(cmd, "once") == 0) {
    toggle();
    return 0;
  }
  if (strcmp(cmd, "list") == 0) {
    list();
    return 0;
  }
  return watch_live();
}
