/* Holds the Mac awake until this process is killed.

   caffeinate -d only sets PreventUserIdleDisplaySleep. On this macOS the
   display still turns off. NoDisplaySleep is the assertion that keeps the
   backlight on, and a user-activity tickle wakes / keeps the idle timer reset.
*/
#include <CoreFoundation/CoreFoundation.h>
#include <IOKit/pwr_mgt/IOPMLib.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

static int hold(CFStringRef type, IOPMAssertionID *id) {
  IOReturn rc = IOPMAssertionCreateWithName(type, kIOPMAssertionLevelOn, CFSTR("Koveh Desk"), id);
  return rc == kIOReturnSuccess;
}

static void tickle(void) {
  IOPMAssertionID id = 0;
  /* Wakes a dark display and resets the user-idle timer. */
  IOPMAssertionDeclareUserActivity(CFSTR("Koveh Desk"), kIOPMUserActiveLocal, &id);
}

int main(int argc, char **argv) {
  int display = 0, idle = 0, disk = 0, system = 0, timeout = 0;
  for (int i = 1; i < argc; i++) {
    if (!strcmp(argv[i], "-d")) display = 1;
    else if (!strcmp(argv[i], "-i")) idle = 1;
    else if (!strcmp(argv[i], "-m")) disk = 1;
    else if (!strcmp(argv[i], "-s")) system = 1;
    else if (!strcmp(argv[i], "-t") && i + 1 < argc) timeout = atoi(argv[++i]);
  }
  if (!display && !idle && !disk && !system) idle = 1;

  IOPMAssertionID ids[6];
  int n = 0;
  if (display) {
    if (hold(kIOPMAssertionTypeNoDisplaySleep, &ids[n])) n++;
    if (hold(kIOPMAssertionTypePreventUserIdleDisplaySleep, &ids[n])) n++;
  }
  if (idle && hold(kIOPMAssertionTypePreventUserIdleSystemSleep, &ids[n])) n++;
  if (disk && hold(CFSTR("PreventDiskIdle"), &ids[n])) n++;
  if (system && hold(kIOPMAssertionTypePreventSystemSleep, &ids[n])) n++;
  if (!n) {
    fputs("fail\n", stdout);
    return 1;
  }
  fprintf(stdout, "holding %d\n", n);
  fflush(stdout);

  /* Wake immediately if the panel was already dark when Keep Awake started. */
  if (display) tickle();

  /* Desk gone (crash, force quit): getppid() turns 1. Release instead of holding the Mac
     awake forever with nothing left to stop us. */
  pid_t parent = getppid();
  int left = timeout;
  for (int tick = 0;; tick++) {
    if (display) tickle();
    sleep(5);
    if (getppid() != parent) break;
    if (timeout && (left -= 5) <= 0) break;
  }
  for (int i = 0; i < n; i++) IOPMAssertionRelease(ids[i]);
  return 0;
}
