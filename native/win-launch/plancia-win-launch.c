/*
 * Per-user launcher for the Windows project-write profile. No service, driver,
 * or machine-wide install. CreateRestrictedToken on the caller's own token does
 * not need SeAssignPrimaryTokenPrivilege.
 *
 * libuv 1.52.1 (Node 24.22.3 in Electron 45.4.1) puts this process in a job
 * that sets JOB_OBJECT_LIMIT_SILENT_BREAKAWAY_OK, so a child is not kept in
 * that job. The shell is created suspended and assigned to a new job that sets
 * only JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE. That job does not set BREAKAWAY_OK
 * or SILENT_BREAKAWAY_OK, so the shell's children stay in it. This process
 * holds the job handle until it exits; node-pty killing this process closes
 * the handle and the job kills the shell tree.
 *
 * The shell inherits this process's console. node-pty attached that console
 * with ConPTY, so resize and console input reach the shell without a second
 * pseudoconsole.
 */
#define UNICODE
#define _UNICODE
#include <windows.h>
#include <stdio.h>
#include <wchar.h>

#ifndef WRITE_RESTRICTED
#define WRITE_RESTRICTED 0x8
#endif

static void fail(const wchar_t *step, DWORD error) {
  fwprintf(stderr, L"plancia-win-launch: %ls (%lu)\n", step, error);
}

static BOOL create_write_sid(PSID *out) {
  SID_IDENTIFIER_AUTHORITY authority = {0, 0, 0, 0, 0, 5};
  DWORD nonce = GetCurrentProcessId() ^ GetTickCount();
  if (nonce == 0) nonce = 1;
  /* S-1-5-100-<pid xor tick>: a restricting SID for this launch only. */
  return AllocateAndInitializeSid(&authority, 2, 100, nonce, 0, 0, 0, 0, 0, 0, out);
}

static BOOL restricted_token(HANDLE *out) {
  HANDLE current = NULL;
  DWORD needed = 0;
  PTOKEN_GROUPS logon = NULL;
  SID_AND_ATTRIBUTES restrictors[3];
  PSID everyone = NULL;
  PSID writeSid = NULL;
  BOOL ok = FALSE;
  if (!OpenProcessToken(GetCurrentProcess(), TOKEN_DUPLICATE | TOKEN_QUERY | TOKEN_ASSIGN_PRIMARY, &current)) {
    fail(L"OpenProcessToken", GetLastError());
    return FALSE;
  }
  GetTokenInformation(current, TokenLogonSid, NULL, 0, &needed);
  logon = (PTOKEN_GROUPS)LocalAlloc(LMEM_FIXED, needed ? needed : sizeof(TOKEN_GROUPS));
  if (!logon || !GetTokenInformation(current, TokenLogonSid, logon, needed, &needed) || logon->GroupCount < 1) {
    fail(L"TokenLogonSid", GetLastError());
    goto done;
  }
  needed = 0;
  CreateWellKnownSid(WinWorldSid, NULL, NULL, &needed);
  everyone = (PSID)LocalAlloc(LMEM_FIXED, needed);
  if (!needed || !everyone || !CreateWellKnownSid(WinWorldSid, NULL, everyone, &needed)) {
    fail(L"Everyone", GetLastError());
    goto done;
  }
  if (!create_write_sid(&writeSid)) {
    fail(L"AllocateAndInitializeSid", GetLastError());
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
    fail(L"CreateRestrictedToken", GetLastError());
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
    fail(L"CreateJobObject", GetLastError());
    return NULL;
  }
  ZeroMemory(&info, sizeof info);
  /* No BREAKAWAY_OK and no SILENT_BREAKAWAY_OK. */
  info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
  if (!SetInformationJobObject(job, JobObjectExtendedLimitInformation, &info, sizeof info)) {
    fail(L"SetInformationJobObject", GetLastError());
    CloseHandle(job);
    return NULL;
  }
  return job;
}

static int probe(void) {
  HANDLE token = NULL;
  HANDLE job = NULL;
  if (!restricted_token(&token) || !(job = create_job())) {
    if (token) CloseHandle(token);
    if (job) CloseHandle(job);
    return 3;
  }
  CloseHandle(token);
  CloseHandle(job);
  fputws(L"probe-ok\n", stdout);
  return 0;
}

static size_t quoted_length(const wchar_t *text) {
  size_t size = 2;
  for (const wchar_t *cursor = text; *cursor; cursor++) size += (*cursor == L'"') ? 2 : 1;
  return size;
}

static wchar_t *quote(const wchar_t *text) {
  size_t cap = quoted_length(text) + 1;
  wchar_t *out = (wchar_t *)LocalAlloc(LMEM_FIXED, cap * sizeof(wchar_t));
  wchar_t *write = out;
  if (!out) return NULL;
  *write++ = L'"';
  for (const wchar_t *cursor = text; *cursor; cursor++) {
    if (*cursor == L'"') *write++ = L'\\';
    *write++ = *cursor;
  }
  *write++ = L'"';
  *write = L'\0';
  return out;
}

static int launch(const wchar_t *cwd, const wchar_t *shell, int argc, wchar_t **argv) {
  HANDLE token = NULL;
  HANDLE job = NULL;
  wchar_t *command = NULL;
  size_t cap = 0;
  STARTUPINFOW startup;
  PROCESS_INFORMATION process;
  DWORD wait = 0;
  int code = 1;
  if (!restricted_token(&token) || !(job = create_job())) {
    code = 3;
    goto done;
  }
  for (int index = 0; index < argc; index++) cap += quoted_length(argv[index]) + 1;
  command = (wchar_t *)LocalAlloc(LMEM_FIXED, (cap + 1) * sizeof(wchar_t));
  if (!command) {
    code = 3;
    goto done;
  }
  command[0] = L'\0';
  for (int index = 0; index < argc; index++) {
    wchar_t *part = quote(argv[index]);
    if (!part) {
      code = 3;
      goto done;
    }
    if (index) wcscat_s(command, cap + 1, L" ");
    wcscat_s(command, cap + 1, part);
    LocalFree(part);
  }
  ZeroMemory(&startup, sizeof startup);
  startup.cb = sizeof startup;
  ZeroMemory(&process, sizeof process);
  if (!CreateProcessAsUserW(token, shell, command, NULL, NULL, TRUE,
      CREATE_SUSPENDED | CREATE_UNICODE_ENVIRONMENT | CREATE_NEW_PROCESS_GROUP,
      NULL, cwd, &startup, &process)) {
    fail(L"CreateProcessAsUser", GetLastError());
    code = 5;
    goto done;
  }
  if (!AssignProcessToJobObject(job, process.hProcess)) {
    fail(L"AssignProcessToJobObject", GetLastError());
    TerminateProcess(process.hProcess, 1);
    CloseHandle(process.hThread);
    CloseHandle(process.hProcess);
    code = 4;
    goto done;
  }
  if (ResumeThread(process.hThread) == (DWORD)-1) {
    fail(L"ResumeThread", GetLastError());
    TerminateProcess(process.hProcess, 1);
    CloseHandle(process.hThread);
    CloseHandle(process.hProcess);
    code = 4;
    goto done;
  }
  CloseHandle(process.hThread);
  wait = WaitForSingleObject(process.hProcess, INFINITE);
  if (wait == WAIT_OBJECT_0) {
    DWORD status = 1;
    GetExitCodeProcess(process.hProcess, &status);
    code = (int)status;
  }
  CloseHandle(process.hProcess);
done:
  if (command) LocalFree(command);
  if (job) CloseHandle(job);
  if (token) CloseHandle(token);
  return code;
}

int wmain(int argc, wchar_t **argv) {
  const wchar_t *cwd = NULL;
  const wchar_t *shell = NULL;
  int rest = 0;
  if (argc >= 2 && wcscmp(argv[1], L"--probe") == 0) return probe();
  for (int index = 1; index < argc; index++) {
    if (wcscmp(argv[index], L"--cwd") == 0 && index + 1 < argc) cwd = argv[++index];
    else if (wcscmp(argv[index], L"--shell") == 0 && index + 1 < argc) shell = argv[++index];
    else if (wcscmp(argv[index], L"--") == 0) {
      rest = index + 1;
      break;
    } else return 2;
  }
  if (!cwd || !shell || rest >= argc) return 2;
  return launch(cwd, shell, argc - rest, argv + rest);
}
