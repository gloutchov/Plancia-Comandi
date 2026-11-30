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
 * --grant-ace <dir> --sid <S-1-9-...> adds one inheritable allow ACE.
 * --remove-ace <dir> --sid <S-1-9-...> removes that SID. icacls looks the SID up
 * as an account and rejects authority 9, so the ACE is edited here.
 * The walk does not follow a junction. The root is checked again immediately
 * before its DACL is written; a reparse root fails closed.
 * --scan-reparse <dir> lists reparse and recall entries without following them.
 * It is a read-only walk (FindFirstFileExW), not a launch. FILE_ATTRIBUTE_REPARSE_POINT
 * covers junctions, symlinks, volume mount points and cloud placeholders. Recall
 * attributes cover OneDrive files that are not also reparse points.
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
#include <aclapi.h>
#include <stdio.h>
#include <stdlib.h>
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

static BOOL create_write_sid(const DWORD sub[4], PSID *out);
static BOOL recall_or_reparse(DWORD attributes);

/* Sets the DACL on this object only. A handle opened on the reparse point does not follow it. */
static int write_dacl(HANDLE handle, PSID sid, BOOL remove_sid, BOOL directory) {
  PACL current = NULL;
  PACL edited = NULL;
  PSECURITY_DESCRIPTOR descriptor = NULL;
  EXPLICIT_ACCESSW entry;
  DWORD status = GetSecurityInfo(handle, SE_FILE_OBJECT, DACL_SECURITY_INFORMATION,
    NULL, NULL, &current, NULL, &descriptor);
  if (status != ERROR_SUCCESS || !current) {
    if (descriptor) LocalFree(descriptor);
    if (status == ERROR_SUCCESS) status = ERROR_INVALID_ACL;
    fail("dacl-read", status, LAUNCHER_TOKEN);
    return LAUNCHER_TOKEN;
  }
  ZeroMemory(&entry, sizeof entry);
  entry.grfAccessPermissions = FILE_GENERIC_READ | FILE_GENERIC_WRITE | FILE_GENERIC_EXECUTE | DELETE;
  entry.grfAccessMode = remove_sid ? REVOKE_ACCESS : GRANT_ACCESS;
  entry.grfInheritance = directory ? (OBJECT_INHERIT_ACE | CONTAINER_INHERIT_ACE) : 0;
  entry.Trustee.TrusteeForm = TRUSTEE_IS_SID;
  entry.Trustee.TrusteeType = TRUSTEE_IS_UNKNOWN;
  entry.Trustee.ptstrName = (LPWSTR)sid;
  status = SetEntriesInAclW(1, &entry, current, &edited);
  LocalFree(descriptor);
  if (status != ERROR_SUCCESS) {
    fail("dacl-edit", status, LAUNCHER_TOKEN);
    return LAUNCHER_TOKEN;
  }
  status = SetSecurityInfo(handle, SE_FILE_OBJECT, DACL_SECURITY_INFORMATION, NULL, NULL, edited, NULL);
  LocalFree(edited);
  if (status != ERROR_SUCCESS) {
    fail("dacl-write", status, LAUNCHER_TOKEN);
    return LAUNCHER_TOKEN;
  }
  return 0;
}

/* Rechecks the reparse bit on the opened object, then edits that object only. */
static int edit_handle(const wchar_t *path, PSID sid, BOOL remove_sid, BOOL directory) {
  HANDLE handle = CreateFileW(path, READ_CONTROL | WRITE_DAC,
    FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
    NULL, OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT, NULL);
  FILE_ATTRIBUTE_TAG_INFO tag;
  int code;
  if (handle == INVALID_HANDLE_VALUE) {
    fail("dacl-read", GetLastError(), LAUNCHER_TOKEN);
    return LAUNCHER_TOKEN;
  }
  if (!GetFileInformationByHandleEx(handle, FileAttributeTagInfo, &tag, sizeof tag)
      || recall_or_reparse(tag.FileAttributes)) {
    DWORD error = GetLastError();
    CloseHandle(handle);
    fail("reparse", error ? error : ERROR_INVALID_PARAMETER, LAUNCHER_USAGE);
    return LAUNCHER_USAGE;
  }
  code = write_dacl(handle, sid, remove_sid, directory);
  CloseHandle(handle);
  return code;
}

/* Modify on the root and each non-reparse child. A junction is not opened and not followed. */
static int edit_ace(const wchar_t *root, const DWORD sub[4], BOOL remove_sid) {
  PSID sid = NULL;
  wchar_t **stack = NULL;
  int count = 0;
  int capacity = 0;
  int seen = 0;
  int code = 0;
  DWORD rootAttr;
  wchar_t *start;
  if (!absolute_path(root) || !create_write_sid(sub, &sid)) {
    fail("argument", ERROR_INVALID_PARAMETER, LAUNCHER_USAGE);
    return LAUNCHER_USAGE;
  }
  rootAttr = GetFileAttributesW(root);
  if (rootAttr == INVALID_FILE_ATTRIBUTES || recall_or_reparse(rootAttr)) {
    fail("reparse", rootAttr == INVALID_FILE_ATTRIBUTES ? GetLastError() : ERROR_INVALID_PARAMETER, LAUNCHER_USAGE);
    FreeSid(sid);
    return LAUNCHER_USAGE;
  }
  code = edit_handle(root, sid, remove_sid, TRUE);
  if (code != 0) { FreeSid(sid); return code; }
  start = _wcsdup(root);
  stack = malloc(sizeof *stack * 32);
  if (!start || !stack) {
    free(start);
    free(stack);
    FreeSid(sid);
    fail("argument", ERROR_NOT_ENOUGH_MEMORY, LAUNCHER_USAGE);
    return LAUNCHER_USAGE;
  }
  capacity = 32;
  stack[count++] = start;
  while (count > 0 && code == 0) {
    wchar_t *dir = stack[--count];
    size_t dirLen = wcslen(dir);
    wchar_t *pattern = malloc((dirLen + 3) * sizeof(wchar_t));
    WIN32_FIND_DATAW data;
    HANDLE find = INVALID_HANDLE_VALUE;
    if (!pattern) { free(dir); code = 1; break; }
    memcpy(pattern, dir, dirLen * sizeof(wchar_t));
    pattern[dirLen] = L'\\';
    pattern[dirLen + 1] = L'*';
    pattern[dirLen + 2] = L'\0';
    find = FindFirstFileExW(pattern, FindExInfoBasic, &data, FindExSearchNameMatch, NULL, FIND_FIRST_EX_LARGE_FETCH);
    free(pattern);
    if (find == INVALID_HANDLE_VALUE) { free(dir); code = 1; break; }
    do {
      size_t nameLen;
      wchar_t *full;
      BOOL directory;
      if (wcscmp(data.cFileName, L".") == 0 || wcscmp(data.cFileName, L"..") == 0) continue;
      if (++seen > 20000) { code = 1; break; }
      if (recall_or_reparse(data.dwFileAttributes)) continue;
      nameLen = wcslen(data.cFileName);
      full = malloc((dirLen + nameLen + 2) * sizeof(wchar_t));
      if (!full) { code = 1; break; }
      memcpy(full, dir, dirLen * sizeof(wchar_t));
      full[dirLen] = L'\\';
      memcpy(full + dirLen + 1, data.cFileName, (nameLen + 1) * sizeof(wchar_t));
      directory = (data.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) != 0;
      code = edit_handle(full, sid, remove_sid, directory);
      if (code != 0) { free(full); break; }
      if (directory) {
        if (count == capacity) {
          int next = capacity * 2;
          wchar_t **grown = realloc(stack, (size_t)next * sizeof *stack);
          if (!grown) { free(full); code = 1; break; }
          stack = grown;
          capacity = next;
        }
        stack[count++] = full;
      } else free(full);
    } while (code == 0 && FindNextFileW(find, &data));
    if (code == 0 && GetLastError() != ERROR_NO_MORE_FILES) code = 1;
    FindClose(find);
    free(dir);
  }
  while (count > 0) free(stack[--count]);
  free(stack);
  FreeSid(sid);
  if (code != 0 && code != LAUNCHER_USAGE && code != LAUNCHER_TOKEN) {
    fail("dacl-write", ERROR_INVALID_PARAMETER, LAUNCHER_TOKEN);
    return LAUNCHER_TOKEN;
  }
  return code;
}

static BOOL create_write_sid(const DWORD sub[4], PSID *out) {
  SID_IDENTIFIER_AUTHORITY authority = {0, 0, 0, 0, 0, 9};
  *out = NULL;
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

#ifndef FILE_ATTRIBUTE_RECALL_ON_OPEN
#define FILE_ATTRIBUTE_RECALL_ON_OPEN 0x00040000
#endif
#ifndef FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS
#define FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS 0x00400000
#endif

static BOOL recall_or_reparse(DWORD attributes) {
  return (attributes & (FILE_ATTRIBUTE_REPARSE_POINT | FILE_ATTRIBUTE_RECALL_ON_OPEN
    | FILE_ATTRIBUTE_RECALL_ON_DATA_ACCESS)) != 0;
}

static int write_scan_line(DWORD attributes, const wchar_t *path) {
  char line[4096];
  char utf8[2048];
  int bytes = WideCharToMultiByte(CP_UTF8, 0, path, -1, utf8, (int)sizeof utf8, NULL, NULL);
  HANDLE out = GetStdHandle(STD_OUTPUT_HANDLE);
  DWORD written = 0;
  int length;
  if (bytes <= 1 || !out || out == INVALID_HANDLE_VALUE) return 1;
  length = snprintf(line, sizeof line, "%lx\t%s\n", (unsigned long)attributes, utf8);
  if (length <= 0 || length >= (int)sizeof line) return 1;
  return WriteFile(out, line, (DWORD)length, &written, NULL) ? 0 : 1;
}

/* Does not descend into a reparse point. Exit 2 means the tree is over 20000 entries. */
static int scan_reparse(const wchar_t *root) {
  wchar_t **stack = NULL;
  int count = 0;
  int capacity = 0;
  int seen = 0;
  int code = 0;
  wchar_t *start = _wcsdup(root);
  DWORD rootAttr;
  if (!start) return 1;
  rootAttr = GetFileAttributesW(root);
  if (rootAttr == INVALID_FILE_ATTRIBUTES) { free(start); return 1; }
  if (recall_or_reparse(rootAttr)) {
    int wrote = write_scan_line(rootAttr, root);
    free(start);
    return wrote == 0 ? 0 : 1;
  }
  stack = malloc(sizeof *stack * 32);
  if (!stack) { free(start); return 1; }
  capacity = 32;
  stack[count++] = start;
  while (count > 0 && code == 0) {
    wchar_t *dir = stack[--count];
    size_t dirLen = wcslen(dir);
    wchar_t *pattern = malloc((dirLen + 3) * sizeof(wchar_t));
    WIN32_FIND_DATAW data;
    HANDLE find = INVALID_HANDLE_VALUE;
    if (!pattern) { free(dir); code = 1; break; }
    memcpy(pattern, dir, dirLen * sizeof(wchar_t));
    pattern[dirLen] = L'\\';
    pattern[dirLen + 1] = L'*';
    pattern[dirLen + 2] = L'\0';
    find = FindFirstFileExW(pattern, FindExInfoBasic, &data, FindExSearchNameMatch, NULL, FIND_FIRST_EX_LARGE_FETCH);
    free(pattern);
    if (find == INVALID_HANDLE_VALUE) { free(dir); code = 1; break; }
    do {
      size_t nameLen;
      wchar_t *full;
      if (wcscmp(data.cFileName, L".") == 0 || wcscmp(data.cFileName, L"..") == 0) continue;
      if (++seen > 20000) { code = 2; break; }
      nameLen = wcslen(data.cFileName);
      full = malloc((dirLen + nameLen + 2) * sizeof(wchar_t));
      if (!full) { code = 1; break; }
      memcpy(full, dir, dirLen * sizeof(wchar_t));
      full[dirLen] = L'\\';
      memcpy(full + dirLen + 1, data.cFileName, (nameLen + 1) * sizeof(wchar_t));
      if (recall_or_reparse(data.dwFileAttributes)) {
        if (write_scan_line(data.dwFileAttributes, full) != 0) code = 1;
        free(full);
      } else if (data.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) {
        if (count == capacity) {
          int next = capacity * 2;
          wchar_t **grown = realloc(stack, (size_t)next * sizeof *stack);
          if (!grown) { free(full); code = 1; break; }
          stack = grown;
          capacity = next;
        }
        stack[count++] = full;
      } else free(full);
    } while (code == 0 && FindNextFileW(find, &data));
    if (code == 0 && GetLastError() != ERROR_NO_MORE_FILES) code = 1;
    FindClose(find);
    free(dir);
  }
  while (count > 0) free(stack[--count]);
  free(stack);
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
  if (argc == 3 && wcscmp(argv[1], L"--scan-reparse") == 0) {
    if (!absolute_path(argv[2])) {
      fail("argument", ERROR_INVALID_PARAMETER, LAUNCHER_USAGE);
      return LAUNCHER_USAGE;
    }
    return scan_reparse(argv[2]);
  }
  if (argc == 5 && (wcscmp(argv[1], L"--grant-ace") == 0 || wcscmp(argv[1], L"--remove-ace") == 0)) {
    if (!parse_sid(argv[4], sub) || wcscmp(argv[3], L"--sid") != 0) {
      fail("argument", ERROR_INVALID_PARAMETER, LAUNCHER_USAGE);
      return LAUNCHER_USAGE;
    }
    return edit_ace(argv[2], sub, wcscmp(argv[1], L"--remove-ace") == 0);
  }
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
