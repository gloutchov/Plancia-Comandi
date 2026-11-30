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
 * Launcher failures use 0x5001-0x5005 and print "plancia-win-launch: launcher".
 * A shell exit code is returned unchanged and without that line.
 * Everyone (S-1-1-0) stays in the restricting list for now, with the logon SID.
 * A later prototype may drop Everyone and try S-1-5-33.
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
#define LAUNCHER_CTRL 0x5005

static void fail(const wchar_t *step, DWORD error, int code) {
  fwprintf(stderr, L"plancia-win-launch: launcher 0x%X %ls (%lu)\n", code, step, error);
}

static BOOL absolute_path(const wchar_t *value) {
  if (!value || !value[0]) return FALSE;
  if (value[0] == L'\\' && value[1] == L'\\') return value[2] != L'\0';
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
    fail(L"OpenProcessToken", GetLastError(), LAUNCHER_TOKEN);
    return FALSE;
  }
  GetTokenInformation(current, TokenLogonSid, NULL, 0, &needed);
  logon = (PTOKEN_GROUPS)LocalAlloc(LMEM_FIXED, needed ? needed : sizeof(TOKEN_GROUPS));
  if (!logon || !GetTokenInformation(current, TokenLogonSid, logon, needed, &needed) || logon->GroupCount < 1) {
    fail(L"TokenLogonSid", GetLastError(), LAUNCHER_TOKEN);
    goto done;
  }
  needed = 0;
  CreateWellKnownSid(WinWorldSid, NULL, NULL, &needed);
  everyone = (PSID)LocalAlloc(LMEM_FIXED, needed);
  if (!needed || !everyone || !CreateWellKnownSid(WinWorldSid, NULL, everyone, &needed)) {
    fail(L"Everyone", GetLastError(), LAUNCHER_TOKEN);
    goto done;
  }
  if (!create_write_sid(sub, &writeSid)) {
    fail(L"AllocateAndInitializeSid", GetLastError(), LAUNCHER_TOKEN);
    goto done;
  }
  ZeroMemory(restrictors, sizeof restrictors);
  restrictors[0].Sid = everyone;
  restrictors[0].Attributes = SE_GROUP_ENABLED | SE_GROUP_ENABLED_BY_DEFAULT;
  restrictors[1].Sid = logon->Groups[0].Sid;
  restrictors[1].Attributes = SE_GROUP_ENABLED | SE_GROUP_ENABLED_BY_DEFAULT;
  restrictors[2].Sid = writeSid;
  restrictors[2].Attributes = SE_GROUP_ENABLED | SE_GROUP_ENABLED_BY_DEFAULT;
  if (!CreateRestrictedToken(current, DISABLE_MAX_PRIVILEGE | WRITE_RESTRICTED,
      0, NULL, 0, NULL, 3, restrictors, out)) {
    fail(L"CreateRestrictedToken", GetLastError(), LAUNCHER_TOKEN);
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
  if (!job) {
    fail(L"CreateJobObject", GetLastError(), LAUNCHER_JOB);
    return NULL;
  }
  ZeroMemory(&info, sizeof info);
  info.BasicLimitInformation.LimitFlags =
    JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE |
    JOB_OBJECT_UILIMIT_HANDLES |
    JOB_OBJECT_UILIMIT_DESKTOP |
    JOB_OBJECT_UILIMIT_GLOBALATOMS |
    JOB_OBJECT_UILIMIT_EXITWINDOWS;
  if (!SetInformationJobObject(job, JobObjectExtendedLimitInformation, &info, sizeof info)) {
    fail(L"SetInformationJobObject", GetLastError(), LAUNCHER_JOB);
    CloseHandle(job);
    return NULL;
  }
  return job;
}

static BOOL WINAPI ignore_interrupt(DWORD kind) {
  if (kind == CTRL_C_EVENT || kind == CTRL_BREAK_EVENT) return TRUE;
  return FALSE;
}

static int probe(const DWORD sub[4]) {
  HANDLE token = NULL;
  HANDLE job = NULL;
  if (!restricted_token(sub, &token) || !(job = create_job())) {
    if (token) CloseHandle(token);
    if (job) CloseHandle(job);
    return LAUNCHER_TOKEN;
  }
  CloseHandle(token);
  CloseHandle(job);
  fputws(L"probe-ok\n", stdout);
  return 0;
}

static int launch_command(const DWORD sub[4], const wchar_t *cwd, const wchar_t *shell, wchar_t *command, BOOL signalChild) {
  HANDLE token = NULL;
  HANDLE job = NULL;
  STARTUPINFOW startup;
  PROCESS_INFORMATION process;
  DWORD wait = WAIT_FAILED;
  int code = LAUNCHER_PROCESS;
  if (!absolute_path(cwd) || !absolute_path(shell)) {
    fail(L"absolute-path", ERROR_INVALID_PARAMETER, LAUNCHER_USAGE);
    return LAUNCHER_USAGE;
  }
  if (!SetConsoleCtrlHandler(ignore_interrupt, TRUE)) {
    fail(L"SetConsoleCtrlHandler", GetLastError(), LAUNCHER_PROCESS);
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
    fail(L"CreateProcessAsUser", GetLastError(), LAUNCHER_PROCESS);
    goto done;
  }
  if (!AssignProcessToJobObject(job, process.hProcess)) {
    fail(L"AssignProcessToJobObject", GetLastError(), LAUNCHER_JOB);
    TerminateProcess(process.hProcess, 1);
    WaitForSingleObject(process.hProcess, 3000);
    CloseHandle(process.hThread);
    CloseHandle(process.hProcess);
    code = LAUNCHER_JOB;
    goto done;
  }
  if (ResumeThread(process.hThread) == (DWORD)-1) {
    fail(L"ResumeThread", GetLastError(), LAUNCHER_JOB);
    TerminateProcess(process.hProcess, 1);
    WaitForSingleObject(process.hProcess, 3000);
    CloseHandle(process.hThread);
    CloseHandle(process.hProcess);
    code = LAUNCHER_JOB;
    goto done;
  }
  CloseHandle(process.hThread);
  fwprintf(stderr, L"plancia-win-launch: shell %lu\n", process.dwProcessId);
  if (signalChild) {
    Sleep(400);
    GenerateConsoleCtrlEvent(CTRL_C_EVENT, 0);
  }
  wait = WaitForSingleObject(process.hProcess, signalChild ? 8000 : INFINITE);
  if (wait != WAIT_OBJECT_0) {
    TerminateProcess(process.hProcess, 1);
    fail(L"child-timeout", wait, LAUNCHER_CTRL);
    code = LAUNCHER_CTRL;
  } else {
    DWORD status = 1;
    if (!GetExitCodeProcess(process.hProcess, &status)) status = LAUNCHER_PROCESS;
    code = (int)status;
  }
  CloseHandle(process.hProcess);
done:
  if (job) CloseHandle(job);
  if (token) CloseHandle(token);
  return code;
}

static int breakaway_child(void) {
  STARTUPINFOW startup;
  PROCESS_INFORMATION process;
  wchar_t command[] = L"C:\\Windows\\System32\\cmd.exe /d /c exit 0";
  ZeroMemory(&startup, sizeof startup);
  startup.cb = sizeof startup;
  ZeroMemory(&process, sizeof process);
  if (CreateProcessW(L"C:\\Windows\\System32\\cmd.exe", command, NULL, NULL, FALSE,
      CREATE_BREAKAWAY_FROM_JOB, NULL, NULL, &startup, &process)) {
    TerminateProcess(process.hProcess, 1);
    CloseHandle(process.hThread);
    CloseHandle(process.hProcess);
    return 9;
  }
  return 0;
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
    fail(L"breakaway-spawn", GetLastError(), LAUNCHER_PROCESS);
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
    GetExitCodeProcess(process.hProcess, &status);
    code = (int)status;
  }
  CloseHandle(process.hProcess);
  CloseHandle(job);
  return code;
}

int wmain(int argc, wchar_t **argv) {
  const wchar_t *cwd = NULL;
  const wchar_t *shell = NULL;
  const wchar_t *commandLine = NULL;
  const wchar_t *sidText = NULL;
  DWORD sub[4];
  wchar_t *writable = NULL;
  int code = LAUNCHER_USAGE;
  if (argc == 2 && wcscmp(argv[1], L"--try-breakaway") == 0) return breakaway_child();
  if (argc == 2 && wcscmp(argv[1], L"--breakaway-smoke") == 0) return breakaway_smoke();
  for (int index = 1; index < argc; index++) {
    if (wcscmp(argv[index], L"--sid") == 0 && index + 1 < argc) sidText = argv[++index];
    else if (wcscmp(argv[index], L"--cwd") == 0 && index + 1 < argc) cwd = argv[++index];
    else if (wcscmp(argv[index], L"--shell") == 0 && index + 1 < argc) shell = argv[++index];
    else if (wcscmp(argv[index], L"--command-line") == 0 && index + 1 < argc) commandLine = argv[++index];
    else if (wcscmp(argv[index], L"--probe") == 0) {
      if (!sidText || !parse_sid(sidText, sub)) {
        fail(L"sid", ERROR_INVALID_PARAMETER, LAUNCHER_USAGE);
        return LAUNCHER_USAGE;
      }
      return probe(sub);
    } else if (wcscmp(argv[index], L"--ctrl-smoke") == 0) {
      if (!sidText || !parse_sid(sidText, sub) || !cwd || !shell || !commandLine) {
        fail(L"ctrl-smoke", ERROR_INVALID_PARAMETER, LAUNCHER_USAGE);
        return LAUNCHER_USAGE;
      }
      writable = _wcsdup(commandLine);
      if (!writable) return LAUNCHER_PROCESS;
      code = launch_command(sub, cwd, shell, writable, TRUE);
      free(writable);
      return code;
    } else {
      fail(L"argument", ERROR_INVALID_PARAMETER, LAUNCHER_USAGE);
      return LAUNCHER_USAGE;
    }
  }
  if (!sidText || !parse_sid(sidText, sub) || !cwd || !shell || !commandLine) {
    fail(L"argument", ERROR_INVALID_PARAMETER, LAUNCHER_USAGE);
    return LAUNCHER_USAGE;
  }
  writable = _wcsdup(commandLine);
  if (!writable) return LAUNCHER_PROCESS;
  code = launch_command(sub, cwd, shell, writable, FALSE);
  free(writable);
  return code;
}
