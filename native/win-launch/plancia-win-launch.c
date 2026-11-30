/*
 * Per-user launcher for the Windows project-write profile. No service, driver,
 * or machine-wide install. CreateRestrictedToken on the caller's own token does
 * not need SeAssignPrimaryTokenPrivilege.
 *
 * node-pty starts this process with CreateProcessW (conpty.cc), not through
 * libuv. libuv 1.52.1 still matters for the Node smoke, which uses
 * child_process: its job sets JOB_OBJECT_LIMIT_SILENT_BREAKAWAY_OK
 * (https://github.com/libuv/libuv/blob/v1.52.1/src/win/process.c). The shell is
 * created suspended and assigned to a new job. That job does not allow
 * breakaway. Nested Jobs says a child stays in the immediate job when that job
 * does not allow breakaway, even if an ancestor job does
 * (https://learn.microsoft.com/en-us/windows/win32/procthread/nested-jobs).
 * This process holds the job handle until it exits.
 *
 * The shell inherits this process's console. node-pty already attached that
 * console to ConPTY, so there is no second pseudoconsole and no handle list:
 * node-pty does not give us the ConPTY handle, and bInheritHandles is FALSE
 * because the token and the job are not inheritable.
 *
 * LimitFlags carries only KILL_ON_JOB_CLOSE. UI limits are a second
 * SetInformationJobObject(JobObjectBasicUIRestrictions). --probe reads both
 * back with QueryInformationJobObject.
 *
 * Launcher failures print "plancia-win-launch: launcher 0x...." on stderr:
 *   0x5001 usage (arguments or a path that is not a local X:\ path)
 *   0x5002 token
 *   0x5003 job (create, limits, or AssignProcessToJobObject)
 *   0x5004 process (create, resume, or an unreadable exit code)
 * A shell can exit with the same number. The stderr line is the distinction.
 * A shell exit is returned unchanged and without that line.
 *
 * --try-breakaway and --breakaway-smoke are compiled only with
 * PLANCIA_LAUNCH_SMOKE, into plancia-win-launch-smoke.exe. That binary is not
 * the one that would ship. Ctrl+C is not generated here: the Windows smoke
 * writes it through node-pty so the CI console is left alone.
 *
 * Everyone (S-1-1-0) stays in the restricting list for now, with the logon SID.
 * A later prototype may drop Everyone and try S-1-5-33.
 * Authority 9 is the SECURITY_RESOURCE_MANAGER_AUTHORITY value in winnt.h.
 * The SID Components page does not document S-1-9 or say that applications
 * may mint it. Four subauthorities come from the parent process.
 */
#include <windows.h>
#include <stdio.h>
#include <wchar.h>

#ifndef WRITE_RESTRICTED
#define WRITE_RESTRICTED 0x8
#endif

#define LAUNCHER_USAGE 0x5001
#define LAUNCHER_TOKEN 0x5002
#define LAUNCHER_JOB 0x5003
#define LAUNCHER_PROCESS 0x5004

/* WriteFile is the prudent choice. fwprintf to a redirected pipe is not reliable
 * on Windows, so the diagnostic is written as bytes on the stderr handle. */
static void fail(const char *step, DWORD error, int code) {
  char line[192];
  HANDLE handle = GetStdHandle(STD_ERROR_HANDLE);
  DWORD written = 0;
  int length = snprintf(line, sizeof line, "plancia-win-launch: launcher 0x%X %s (%lu)\n",
    code, step, (unsigned long)error);
  if (length < 0 || !handle || handle == INVALID_HANDLE_VALUE) return;
  if (length >= (int)sizeof line) length = (int)sizeof line - 1;
  WriteFile(handle, line, (DWORD)length, &written, NULL);
}

/* Local drive only. UNC, \\?\ and \\.\ are rejected. */
static BOOL absolute_path(const wchar_t *value) {
  if (!value || !value[0] || value[0] == L'\\') return FALSE;
  return ((value[0] >= L'A' && value[0] <= L'Z') || (value[0] >= L'a' && value[0] <= L'z'))
    && value[1] == L':' && value[2] == L'\\';
}

static BOOL parse_sid(const wchar_t *text, DWORD sub[4]) {
  unsigned int count = 0;
  const wchar_t *cursor = text;
  if (!text || wcsncmp(text, L"S-1-9-", 6) != 0) return FALSE;
  cursor += 6;
  while (count < 4) {
    unsigned __int64 value = 0;
    if (*cursor < L'0' || *cursor > L'9') return FALSE;
    if (*cursor == L'0' && cursor[1] >= L'0' && cursor[1] <= L'9') return FALSE;
    while (*cursor >= L'0' && *cursor <= L'9') {
      value = value * 10 + (unsigned)(*cursor - L'0');
      if (value > 0xFFFFFFFF) return FALSE;
      cursor++;
    }
    sub[count++] = (DWORD)value;
    if (count < 4) {
      if (*cursor != L'-') return FALSE;
      cursor++;
    }
  }
  return *cursor == L'\0';
}

static BOOL create_write_sid(const DWORD sub[4], PSID *out) {
  SID_IDENTIFIER_AUTHORITY authority = {0, 0, 0, 0, 0, 9};
  return AllocateAndInitializeSid(&authority, 4, sub[0], sub[1], sub[2], sub[3], 0, 0, 0, 0, out);
}

static BOOL restricted_token(const DWORD sub[4], HANDLE *out) {
  HANDLE current = NULL;
  DWORD needed = 0;
  PTOKEN_GROUPS logon = NULL;
  SID_AND_ATTRIBUTES restrictors[3];
  PSID everyone = NULL;
  PSID writeSid = NULL;
  BOOL ok = FALSE;
  if (!OpenProcessToken(GetCurrentProcess(), TOKEN_DUPLICATE | TOKEN_QUERY | TOKEN_ASSIGN_PRIMARY, &current)) {
    fail("OpenProcessToken", GetLastError(), LAUNCHER_TOKEN);
    return FALSE;
  }
  /* An interactive logon has a logon SID. A service session may not: that is a
   * closed failure, not a token without the logon SID. */
  if (!GetTokenInformation(current, TokenLogonSid, NULL, 0, &needed)) {
    DWORD error = GetLastError();
    if (error != ERROR_INSUFFICIENT_BUFFER || needed < sizeof(TOKEN_GROUPS)) {
      fail("TokenLogonSid", error, LAUNCHER_TOKEN);
      goto done;
    }
  }
  logon = (PTOKEN_GROUPS)LocalAlloc(LMEM_FIXED, needed);
  if (!logon || !GetTokenInformation(current, TokenLogonSid, logon, needed, &needed)) {
    fail("TokenLogonSid", GetLastError(), LAUNCHER_TOKEN);
    goto done;
  }
  if (logon->GroupCount < 1 || !IsValidSid(logon->Groups[0].Sid)) {
    fail("TokenLogonSid", ERROR_NOT_FOUND, LAUNCHER_TOKEN);
    goto done;
  }
  everyone = (PSID)LocalAlloc(LMEM_FIXED, SECURITY_MAX_SID_SIZE);
  needed = SECURITY_MAX_SID_SIZE;
  if (!everyone || !CreateWellKnownSid(WinWorldSid, NULL, everyone, &needed)) {
    fail("Everyone", GetLastError(), LAUNCHER_TOKEN);
    goto done;
  }
  if (!create_write_sid(sub, &writeSid) || !IsValidSid(writeSid)) {
    fail("AllocateAndInitializeSid", GetLastError(), LAUNCHER_TOKEN);
    goto done;
  }
  /* CreateRestrictedToken requires Attributes == 0 on restricting SIDs.
   * https://learn.microsoft.com/en-us/windows/win32/api/securitybaseapi/nf-securitybaseapi-createrestrictedtoken */
  ZeroMemory(restrictors, sizeof restrictors);
  restrictors[0].Sid = everyone;
  restrictors[1].Sid = logon->Groups[0].Sid;
  restrictors[2].Sid = writeSid;
  if (!CreateRestrictedToken(current, DISABLE_MAX_PRIVILEGE | WRITE_RESTRICTED,
      0, NULL, 0, NULL, 3, restrictors, out)) {
    fail("CreateRestrictedToken", GetLastError(), LAUNCHER_TOKEN);
    goto done;
  }
  ok = TRUE;
done:
  if (writeSid) FreeSid(writeSid);
  if (everyone) LocalFree(everyone);
  if (logon) LocalFree(logon);
  CloseHandle(current);
  return ok;
}

static HANDLE create_job(void) {
  HANDLE job = CreateJobObjectW(NULL, NULL);
  JOBOBJECT_EXTENDED_LIMIT_INFORMATION info;
  JOBOBJECT_BASIC_UI_RESTRICTIONS ui;
  if (!job) {
    fail("CreateJobObject", GetLastError(), LAUNCHER_JOB);
    return NULL;
  }
  ZeroMemory(&info, sizeof info);
  info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
  if (!SetInformationJobObject(job, JobObjectExtendedLimitInformation, &info, sizeof info)) {
    fail("SetInformationJobObject", GetLastError(), LAUNCHER_JOB);
    CloseHandle(job);
    return NULL;
  }
  ZeroMemory(&ui, sizeof ui);
  ui.UIRestrictionsClass =
    JOB_OBJECT_UILIMIT_HANDLES |
    JOB_OBJECT_UILIMIT_DESKTOP |
    JOB_OBJECT_UILIMIT_GLOBALATOMS |
    JOB_OBJECT_UILIMIT_EXITWINDOWS;
  if (!SetInformationJobObject(job, JobObjectBasicUIRestrictions, &ui, sizeof ui)) {
    fail("SetInformationJobObject", GetLastError(), LAUNCHER_JOB);
    CloseHandle(job);
    return NULL;
  }
  return job;
}

static BOOL query_job(HANDLE job, DWORD *limit, DWORD *uiFlags) {
  JOBOBJECT_EXTENDED_LIMIT_INFORMATION info;
  JOBOBJECT_BASIC_UI_RESTRICTIONS ui;
  DWORD returned = 0;
  ZeroMemory(&info, sizeof info);
  ZeroMemory(&ui, sizeof ui);
  if (!QueryInformationJobObject(job, JobObjectExtendedLimitInformation, &info, sizeof info, &returned)) return FALSE;
  if (!QueryInformationJobObject(job, JobObjectBasicUIRestrictions, &ui, sizeof ui, &returned)) return FALSE;
  *limit = info.BasicLimitInformation.LimitFlags;
  *uiFlags = ui.UIRestrictionsClass;
  return TRUE;
}

static BOOL WINAPI ignore_interrupt(DWORD kind) {
  if (kind == CTRL_C_EVENT || kind == CTRL_BREAK_EVENT) return TRUE;
  return FALSE;
}

static int probe(const DWORD sub[4]) {
  HANDLE token = NULL;
  HANDLE job = NULL;
  DWORD limit = 0;
  DWORD ui = 0;
  if (!restricted_token(sub, &token)) return LAUNCHER_TOKEN;
  job = create_job();
  if (!job) {
    CloseHandle(token);
    return LAUNCHER_JOB;
  }
  if (!query_job(job, &limit, &ui)) {
    fail("QueryInformationJobObject", GetLastError(), LAUNCHER_JOB);
    CloseHandle(job);
    CloseHandle(token);
    return LAUNCHER_JOB;
  }
  CloseHandle(token);
  CloseHandle(job);
  fwprintf(stdout, L"probe-ok limit=0x%lX ui=0x%lX\n", limit, ui);
  return 0;
}

static int launch_command(const DWORD sub[4], const wchar_t *cwd, const wchar_t *shell, wchar_t *command) {
  HANDLE token = NULL;
  HANDLE job = NULL;
  STARTUPINFOW startup;
  PROCESS_INFORMATION process;
  DWORD wait = WAIT_FAILED;
  int code = LAUNCHER_PROCESS;
  if (!absolute_path(cwd) || !absolute_path(shell)) {
    fail("absolute-path", ERROR_INVALID_PARAMETER, LAUNCHER_USAGE);
    return LAUNCHER_USAGE;
  }
  if (!SetConsoleCtrlHandler(ignore_interrupt, TRUE)) {
    fail("SetConsoleCtrlHandler", GetLastError(), LAUNCHER_PROCESS);
    return LAUNCHER_PROCESS;
  }
  if (!restricted_token(sub, &token)) return LAUNCHER_TOKEN;
  if (!(job = create_job())) {
    CloseHandle(token);
    return LAUNCHER_JOB;
  }
  ZeroMemory(&startup, sizeof startup);
  startup.cb = sizeof startup;
  ZeroMemory(&process, sizeof process);
  if (!CreateProcessAsUserW(token, shell, command, NULL, NULL, FALSE,
      CREATE_SUSPENDED | CREATE_UNICODE_ENVIRONMENT,
      NULL, cwd, &startup, &process)) {
    fail("CreateProcessAsUser", GetLastError(), LAUNCHER_PROCESS);
    goto done;
  }
  if (!AssignProcessToJobObject(job, process.hProcess)) {
    fail("AssignProcessToJobObject", GetLastError(), LAUNCHER_JOB);
    TerminateProcess(process.hProcess, 1);
    WaitForSingleObject(process.hProcess, 3000);
    CloseHandle(process.hThread);
    CloseHandle(process.hProcess);
    code = LAUNCHER_JOB;
    goto done;
  }
  if (ResumeThread(process.hThread) == (DWORD)-1) {
    fail("ResumeThread", GetLastError(), LAUNCHER_PROCESS);
    TerminateProcess(process.hProcess, 1);
    WaitForSingleObject(process.hProcess, 3000);
    CloseHandle(process.hThread);
    CloseHandle(process.hProcess);
    code = LAUNCHER_PROCESS;
    goto done;
  }
  CloseHandle(process.hThread);
  wait = WaitForSingleObject(process.hProcess, INFINITE);
  if (wait != WAIT_OBJECT_0) {
    TerminateProcess(process.hProcess, 1);
    fail("WaitForSingleObject", GetLastError(), LAUNCHER_PROCESS);
    code = LAUNCHER_PROCESS;
  } else {
    DWORD status = 1;
    if (!GetExitCodeProcess(process.hProcess, &status)) {
      fail("GetExitCodeProcess", GetLastError(), LAUNCHER_PROCESS);
      code = LAUNCHER_PROCESS;
    } else {
      code = (int)status;
    }
  }
  CloseHandle(process.hProcess);
done:
  if (job) CloseHandle(job);
  if (token) CloseHandle(token);
  return code;
}

#ifdef PLANCIA_LAUNCH_SMOKE
/* 0 means the breakaway was denied with ERROR_ACCESS_DENIED.
 * 9 means CreateProcessW succeeded, which is a failed check.
 * Any other Win32 error returns 0x5004. */
static int breakaway_child(void) {
  wchar_t directory[MAX_PATH];
  wchar_t cmd[MAX_PATH + 16];
  wchar_t command[MAX_PATH + 64];
  STARTUPINFOW startup;
  PROCESS_INFORMATION process;
  UINT length = GetSystemDirectoryW(directory, MAX_PATH);
  DWORD error = ERROR_SUCCESS;
  if (length == 0 || length >= MAX_PATH) {
    fail("GetSystemDirectory", GetLastError(), LAUNCHER_PROCESS);
    return LAUNCHER_PROCESS;
  }
  if (swprintf(cmd, MAX_PATH + 16, L"%ls\\cmd.exe", directory) < 0 ||
      swprintf(command, MAX_PATH + 64, L"\"%ls\" /d /c exit 0", cmd) < 0) {
    fail("command", ERROR_INVALID_PARAMETER, LAUNCHER_USAGE);
    return LAUNCHER_USAGE;
  }
  ZeroMemory(&startup, sizeof startup);
  startup.cb = sizeof startup;
  ZeroMemory(&process, sizeof process);
  if (CreateProcessW(cmd, command, NULL, NULL, FALSE, CREATE_BREAKAWAY_FROM_JOB, NULL, NULL, &startup, &process)) {
    TerminateProcess(process.hProcess, 1);
    CloseHandle(process.hThread);
    CloseHandle(process.hProcess);
    return 9;
  }
  error = GetLastError();
  if (error == ERROR_ACCESS_DENIED) return 0;
  fail("CreateProcessW", error, LAUNCHER_PROCESS);
  return LAUNCHER_PROCESS;
}

static int breakaway_smoke(void) {
  wchar_t self[MAX_PATH];
  wchar_t command[MAX_PATH + 32];
  HANDLE job = NULL;
  STARTUPINFOW startup;
  PROCESS_INFORMATION process;
  DWORD length = GetModuleFileNameW(NULL, self, MAX_PATH);
  int code = LAUNCHER_JOB;
  if (!length || length >= MAX_PATH) return LAUNCHER_USAGE;
  job = create_job();
  if (!job) return LAUNCHER_JOB;
  if (swprintf(command, MAX_PATH + 32, L"\"%ls\" --try-breakaway", self) < 0) {
    CloseHandle(job);
    return LAUNCHER_USAGE;
  }
  ZeroMemory(&startup, sizeof startup);
  startup.cb = sizeof startup;
  ZeroMemory(&process, sizeof process);
  if (!CreateProcessW(self, command, NULL, NULL, FALSE, CREATE_SUSPENDED, NULL, NULL, &startup, &process)) {
    fail("breakaway-spawn", GetLastError(), LAUNCHER_PROCESS);
    CloseHandle(job);
    return LAUNCHER_PROCESS;
  }
  if (!AssignProcessToJobObject(job, process.hProcess) || ResumeThread(process.hThread) == (DWORD)-1) {
    TerminateProcess(process.hProcess, 1);
    WaitForSingleObject(process.hProcess, 3000);
    CloseHandle(process.hThread);
    CloseHandle(process.hProcess);
    CloseHandle(job);
    return LAUNCHER_JOB;
  }
  CloseHandle(process.hThread);
  if (WaitForSingleObject(process.hProcess, 8000) == WAIT_OBJECT_0) {
    DWORD status = LAUNCHER_PROCESS;
    if (!GetExitCodeProcess(process.hProcess, &status)) status = LAUNCHER_PROCESS;
    code = (int)status;
  } else {
    TerminateProcess(process.hProcess, 1);
    code = LAUNCHER_PROCESS;
  }
  CloseHandle(process.hProcess);
  CloseHandle(job);
  return code;
}
#endif

int wmain(int argc, wchar_t **argv) {
  const wchar_t *cwd = NULL;
  const wchar_t *shell = NULL;
  const wchar_t *commandLine = NULL;
  const wchar_t *sidText = NULL;
  DWORD sub[4];
  wchar_t *writable = NULL;
  int code = LAUNCHER_USAGE;
#ifdef PLANCIA_LAUNCH_SMOKE
  if (argc == 2 && wcscmp(argv[1], L"--try-breakaway") == 0) return breakaway_child();
  if (argc == 2 && wcscmp(argv[1], L"--breakaway-smoke") == 0) return breakaway_smoke();
#endif
  for (int index = 1; index < argc; index++) {
    if (wcscmp(argv[index], L"--sid") == 0 && index + 1 < argc) sidText = argv[++index];
    else if (wcscmp(argv[index], L"--cwd") == 0 && index + 1 < argc) cwd = argv[++index];
    else if (wcscmp(argv[index], L"--shell") == 0 && index + 1 < argc) shell = argv[++index];
    else if (wcscmp(argv[index], L"--command-line") == 0 && index + 1 < argc) commandLine = argv[++index];
    else if (wcscmp(argv[index], L"--probe") == 0) {
      if (!sidText || !parse_sid(sidText, sub)) {
        fail("sid", ERROR_INVALID_PARAMETER, LAUNCHER_USAGE);
        return LAUNCHER_USAGE;
      }
      return probe(sub);
    } else {
      fail("argument", ERROR_INVALID_PARAMETER, LAUNCHER_USAGE);
      return LAUNCHER_USAGE;
    }
  }
  if (!sidText || !parse_sid(sidText, sub) || !cwd || !shell || !commandLine) {
    fail("argument", ERROR_INVALID_PARAMETER, LAUNCHER_USAGE);
    return LAUNCHER_USAGE;
  }
  writable = _wcsdup(commandLine);
  if (!writable) return LAUNCHER_PROCESS;
  code = launch_command(sub, cwd, shell, writable);
  free(writable);
  return code;
}
