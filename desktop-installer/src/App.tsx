import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Check, Minus, X } from "lucide-react";

type Lang = "th" | "en";
type Flow = "install" | "uninstall";
type Page = "lang" | "home" | "intro" | "type" | "uninstall" | "work" | "done";

const TEXT = {
  th: {
    winInstall: "ติดตั้ง Sun City",
    winUninstall: "ถอนการติดตั้ง Sun City",
    stepsInstall: ["ภาษา", "แนะนำโปรแกรม", "รูปแบบการติดตั้ง", "กำลังติดตั้ง", "สรุปผล"],
    stepsUninstall: ["ภาษา", "ถอนการติดตั้ง", "กำลังลบไฟล์", "สรุปผล"],
    langTitle: "เลือกภาษา",
    langSub: "ตัวติดตั้งและโปรแกรม Sun City จะใช้ภาษานี้ คุณสามารถเปลี่ยนได้ภายหลัง",
    homeTitle: "Sun City ติดตั้งอยู่แล้ว",
    homeSub: "พบ Sun City - Developer Feedback บนเครื่องนี้แล้ว คุณต้องการทำอะไร?",
    homeUpdate: "อัปเดตเป็นเวอร์ชันล่าสุด (v1.0.2)",
    homeUpdateDesc: "อัปเดตตัวโปรแกรมทับของเดิม โดยข้อมูลล็อกอินและการตั้งค่าทั้งหมดยังคงอยู่",
    homeChange: "เปลี่ยนตัวเลือกการติดตั้ง",
    homeChangeDesc: "เลือกโฟลเดอร์ติดตั้ง ชอร์ตคัต และการเปิดพร้อม Windows ใหม่",
    homeUninstall: "ถอนการติดตั้ง Sun City",
    homeUninstallDesc: "ลบไฟล์โปรแกรม ชอร์ตคัต และการเปิดอัตโนมัติออกจากเครื่องนี้",
    introTitle: "ยินดีต้อนรับสู่ตัวติดตั้ง Sun City",
    introP1:
      "Sun City - Developer Feedback เป็นโปรแกรม Desktop ที่เขียนด้วย Rust (Tauri v2) สำหรับทีม Admin และ Developer ในการส่งข้อเสนอ แจ้งบั๊ก รีเช็คงาน และสนทนาแบบ Real-time",
    introP2:
      "การติดตั้งทั้งหมดจะทำเฉพาะบัญชีผู้ใช้ของคุณโดยไม่ต้องใช้สิทธิ์ผู้ดูแลระบบ (Admin) และสามารถถอนการติดตั้งออกได้ทุกเมื่อ",
    introVer: "เวอร์ชัน: 1.0.2 (Rust Standalone · System Tray · Auto-Update)",
    introFoot:
      "Sun City - Developer Feedback · Private Internal System สำหรับทีมงาน Sun City RP เท่านั้น",
    typeTitle: "รูปแบบการติดตั้ง",
    modeFull: "ติดตั้งมาตรฐาน (แนะนำ)",
    modeFullDesc: "สร้างชอร์ตคัตหน้าจอ + เมนู Start และพร้อมรับแจ้งเตือนผ่าน System Tray",
    modeMinimal: "ติดตั้งแบบประหยัดพื้นที่",
    modeMinimalDesc: "ติดตั้งเฉพาะตัวโปรแกรมในโฟลเดอร์ที่เลือก ไม่สร้างไอคอนบนหน้าจอ",
    chkDesktop: "สร้างไอคอนบนหน้าจอ (Desktop Shortcut)",
    chkStart: "เพิ่มในเมนู Start (Start Menu)",
    chkAutostart: "เปิด Sun City อัตโนมัติเมื่อเปิดเครื่อง Windows",
    folderLabel: "โฟลเดอร์ติดตั้ง",
    uninstTitle: "ถอนการติดตั้ง Sun City",
    uninstP1:
      "ระบบจะปิดโปรแกรม Sun City ที่ทำงานอยู่และลบไฟล์โปรแกรม ชอร์ตคัตบนหน้าจอ เมนู Start และการเปิดอัตโนมัติออกทั้งหมด (ข้อมูลบนเซิร์ฟเวอร์ยังคงอยู่ครบ)",
    installingTitle: "กำลังติดตั้ง…",
    uninstallingTitle: "กำลังถอนการติดตั้ง…",
    doneInstallTitle: "การติดตั้งเสร็จสมบูรณ์",
    doneInstallSub: "Sun City - Developer Feedback พร้อมใช้งานบนเครื่องของคุณแล้ว",
    doneUninstallTitle: "ถอนการติดตั้งเรียบร้อยแล้ว",
    doneUninstallSub: "ลบไฟล์โปรแกรมและชอร์ตคัตของ Sun City ออกจากเครื่องนี้แล้ว",
    doneErrorTitle: "เกิดข้อผิดพลาด",
    launchNow: "เปิด Sun City ทันที",
    back: "ย้อนกลับ",
    continue: "ดำเนินการต่อ",
    install: "ติดตั้ง",
    uninstall: "ถอนการติดตั้ง",
    close: "ปิด",
  },
  en: {
    winInstall: "Install Sun City",
    winUninstall: "Uninstall Sun City",
    stepsInstall: ["Language", "Introduction", "Installation Type", "Installation", "Summary"],
    stepsUninstall: ["Language", "Uninstall", "Removal", "Summary"],
    langTitle: "Choose a Language",
    langSub: "The installer and Sun City will use this language. You can change it later.",
    homeTitle: "Sun City is already installed",
    homeSub: "Sun City - Developer Feedback is already on this PC. What would you like to do?",
    homeUpdate: "Update to v1.0.2",
    homeUpdateDesc: "Replaces the program with the latest version while keeping your login session.",
    homeChange: "Change installation options",
    homeChangeDesc: "Configure destination folder, shortcuts, and Windows startup options.",
    homeUninstall: "Uninstall Sun City",
    homeUninstallDesc: "Removes the app, Desktop/Start shortcuts, and auto-start entry.",
    introTitle: "Welcome to the Sun City Installer",
    introP1:
      "Sun City - Developer Feedback is a standalone Rust (Tauri v2) desktop app for Admins and Developers to track ideas, bugs, re-checks, and real-time chat.",
    introP2:
      "Everything is installed for your user only, without administrator rights, and can be cleanly removed at any time.",
    introVer: "Version: 1.0.2 (Rust Standalone · System Tray · Auto-Update)",
    introFoot: "Sun City - Developer Feedback · Private Internal System for Sun City RP Team.",
    typeTitle: "Installation Type",
    modeFull: "Standard Install (Recommended)",
    modeFullDesc: "Installs Sun City with Desktop & Start Menu shortcuts ready for System Tray.",
    modeMinimal: "Minimal Install",
    modeMinimalDesc: "Installs the app into the target folder without cluttering your Desktop.",
    chkDesktop: "Create Desktop shortcut",
    chkStart: "Add to Start Menu",
    chkAutostart: "Open Sun City when you sign in to Windows",
    folderLabel: "Destination folder",
    uninstTitle: "Uninstall Sun City",
    uninstP1:
      "Sun City will be closed and removed along with its shortcuts and auto-start entry. All server data remains safely stored.",
    installingTitle: "Installing…",
    uninstallingTitle: "Uninstalling…",
    doneInstallTitle: "The installation was completed successfully.",
    doneInstallSub: "Sun City - Developer Feedback is ready to use on this PC.",
    doneUninstallTitle: "Sun City was uninstalled.",
    doneUninstallSub: "All local app files and shortcuts have been removed.",
    doneErrorTitle: "Something went wrong",
    launchNow: "Open Sun City now",
    back: "Go Back",
    continue: "Continue",
    install: "Install",
    uninstall: "Uninstall",
    close: "Close",
  },
} as const;

function RadioCard({
  title,
  desc,
  selected,
  onClick,
  tall = false,
}: {
  title: string;
  desc: string;
  selected: boolean;
  onClick: () => void;
  tall?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-start gap-3 rounded-[10px] px-3.5 py-3 text-left transition-all cursor-pointer ${
        tall ? "min-h-[86px]" : "min-h-[64px]"
      } ${
        selected
          ? "border-2 border-[#0A84FF] bg-[#0A84FF]/[0.08]"
          : "border border-black/10 bg-white hover:bg-[#F5F5F7]"
      }`}
    >
      <span
        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
          selected ? "bg-[#0A84FF]" : "border border-black/30 bg-white"
        }`}
      >
        {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
      </span>
      <span className="min-w-0">
        <span className="block text-[13.5px] font-semibold leading-tight text-[#1D1D1F]">
          {title}
        </span>
        <span className="mt-1 block text-[11.5px] leading-snug text-[#6E6E73]">
          {desc}
        </span>
      </span>
    </button>
  );
}

function MacCheckBox({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex items-center gap-2.5 text-left text-[13px] text-[#1D1D1F] cursor-pointer"
    >
      <span
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] transition-colors ${
          checked
            ? "bg-[#0A84FF] text-white"
            : "border border-black/25 bg-white"
        }`}
      >
        {checked && <Check className="h-3 w-3 stroke-[3]" />}
      </span>
      <span>{label}</span>
    </button>
  );
}

export function App() {
  const [lang, setLang] = useState<Lang>("th");
  const [flow, setFlow] = useState<Flow>("install");
  const [page, setPage] = useState<Page>("lang");
  const [alreadyInstalled, setAlreadyInstalled] = useState(false);
  const [homeChoice, setHomeChoice] = useState<0 | 1 | 2>(0);
  const [installMode, setInstallMode] = useState<0 | 1>(0);
  const [installDir, setInstallDir] = useState("");
  const [desktopShortcut, setDesktopShortcut] = useState(true);
  const [startMenuShortcut, setStartMenuShortcut] = useState(true);
  const [autostart, setAutostart] = useState(true);
  const [launchAfter, setLaunchAfter] = useState(true);

  const [progress, setProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState("");
  const [installedExe, setInstalledExe] = useState("");
  const [workOk, setWorkOk] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [hoverLights, setHoverLights] = useState(false);

  const t = TEXT[lang];

  useEffect(() => {
    void invoke<{ installed: boolean; install_dir: string; exe_path: string }>(
      "get_install_status",
    )
      .then((st) => {
        setAlreadyInstalled(st.installed);
        setInstallDir(st.install_dir);
        setInstalledExe(st.exe_path);
      })
      .catch(() => setInstallDir("C:\\Users\\Public\\Sun City - Developer Feedback"));

    const unlisten = listen<{ percent: number; message: string }>(
      "install-progress",
      (ev) => {
        setProgress(ev.payload.percent);
        setStatusMsg(ev.payload.message);
      },
    );
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  const steps = flow === "uninstall" ? t.stepsUninstall : t.stepsInstall;
  const activeStepIdx = (() => {
    if (flow === "uninstall") {
      if (page === "lang") return 0;
      if (page === "uninstall" || page === "home") return 1;
      if (page === "work") return 2;
      return 3;
    }
    if (page === "lang") return 0;
    if (page === "intro" || page === "home") return 1;
    if (page === "type") return 2;
    if (page === "work") return 3;
    return 4;
  })();

  const runInstall = async () => {
    setFlow("install");
    setPage("work");
    setWorkOk(true);
    setErrorMsg("");
    setProgress(10);
    try {
      const exe = await invoke<string>("install_suncity", {
        installDir,
        createDesktopShortcut: desktopShortcut,
        createStartMenuShortcut: startMenuShortcut,
        autostart,
      });
      setInstalledExe(exe);
      setWorkOk(true);
      setProgress(100);
      setTimeout(() => setPage("done"), 350);
    } catch (err) {
      setWorkOk(false);
      setErrorMsg(typeof err === "string" ? err : "Installation failed");
      setPage("done");
    }
  };

  const runUninstall = async () => {
    setFlow("uninstall");
    setPage("work");
    setWorkOk(true);
    setErrorMsg("");
    setProgress(15);
    try {
      await invoke("uninstall_suncity", { installDir });
      setWorkOk(true);
      setProgress(100);
      setTimeout(() => setPage("done"), 350);
    } catch (err) {
      setWorkOk(false);
      setErrorMsg(typeof err === "string" ? err : "Uninstall failed");
      setPage("done");
    }
  };

  const handleNext = () => {
    if (page === "lang") {
      setPage(alreadyInstalled ? "home" : "intro");
    } else if (page === "home") {
      if (homeChoice === 0) void runInstall();
      else if (homeChoice === 1) {
        setFlow("install");
        setPage("type");
      } else {
        setFlow("uninstall");
        setPage("uninstall");
      }
    } else if (page === "intro") {
      setPage("type");
    } else if (page === "type") {
      void runInstall();
    } else if (page === "uninstall") {
      void runUninstall();
    } else if (page === "done") {
      if (workOk && flow === "install" && launchAfter && installedExe) {
        void invoke("launch_installed_app", { exePath: installedExe });
      } else {
        void invoke("close_installer");
      }
    }
  };

  const handleBack = () => {
    if (page === "intro" || page === "home") setPage("lang");
    else if (page === "type") setPage(alreadyInstalled ? "home" : "intro");
    else if (page === "uninstall") {
      setFlow("install");
      setPage("home");
    }
  };

  const showBack =
    page === "intro" || page === "home" || page === "type" || page === "uninstall";

  const nextLabel =
    page === "type"
      ? t.install
      : page === "uninstall"
        ? t.uninstall
        : page === "done"
          ? t.close
          : t.continue;

  const win = getCurrentWindow();

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden rounded-[12px] bg-[#ECECEE] text-[#1D1D1F] border border-black/[0.12]">
      {/* Exact WacOSSetup 40px Titlebar with hover traffic-light glyphs */}
      <header
        data-tauri-drag-region
        className="relative flex h-[40px] shrink-0 items-center justify-center"
      >
        <div
          onMouseEnter={() => setHoverLights(true)}
          onMouseLeave={() => setHoverLights(false)}
          className="absolute left-[15.5px] flex items-center gap-[7px]"
        >
          <button
            type="button"
            onClick={() => void invoke("close_installer")}
            title="Close"
            className="flex h-[13px] w-[13px] items-center justify-center rounded-full bg-[#FF5F57] cursor-pointer"
          >
            {hoverLights && <X className="h-[8px] w-[8px] text-[#4D0000] stroke-[2.5]" />}
          </button>
          <button
            type="button"
            onClick={() => void win.minimize()}
            title="Minimize"
            className="flex h-[13px] w-[13px] items-center justify-center rounded-full bg-[#FEBC2E] cursor-pointer"
          >
            {hoverLights && <Minus className="h-[8px] w-[8px] text-[#5A3A00] stroke-[2.5]" />}
          </button>
          <span className="h-[13px] w-[13px] rounded-full bg-black/[0.14]" />
        </div>
        <span
          data-tauri-drag-region
          className="text-[13px] font-semibold text-[#1D1D1F]"
        >
          {flow === "uninstall" ? t.winUninstall : t.winInstall}
        </span>
      </header>

      {/* Main Content Area: Exact SIDE = 230px, ContentR = left 236..778, top 48..496 */}
      <div className="flex min-h-0 flex-1 pr-[22px] pt-[8px]">
        {/* Left Sidebar (230px) */}
        <aside className="flex w-[236px] shrink-0 flex-col">
          <div className="mt-[14px] mb-[28px] flex justify-center pr-[6px]">
            <img
              src="/logo.jpg"
              alt="Sun City RP"
              className="h-[80px] w-[80px] rounded-[18px] border border-black/10 bg-black object-cover shadow-[0_6px_16px_rgba(0,0,0,0.14)]"
            />
          </div>

          <ol className="space-y-[10px]">
            {steps.map((label, idx) => {
              const done = idx < activeStepIdx || (page === "done" && idx === activeStepIdx && workOk);
              const now = idx === activeStepIdx;
              return (
                <li
                  key={label}
                  className="flex h-[20px] items-center pl-[31px] text-[13px]"
                >
                  {now && !done ? (
                    <span className="mr-[11px] h-[10px] w-[10px] shrink-0 rounded-full bg-[#0A84FF]" />
                  ) : done ? (
                    <span className="mr-[11px] h-[10px] w-[10px] shrink-0 rounded-full bg-[#8E8E93]" />
                  ) : (
                    <span className="mr-[11px] h-[9px] w-[9px] shrink-0 rounded-full border-[1.2px] border-black/25 bg-transparent" />
                  )}
                  <span
                    className={
                      now
                        ? "font-semibold text-[#1D1D1F]"
                        : "font-normal text-[#6E6E73]"
                    }
                  >
                    {label}
                  </span>
                </li>
              );
            })}
          </ol>
        </aside>

        {/* Right White Content Card (exact WacOSSetup rounded-10, border black/8, padding 26px 30px) */}
        <main className="flex flex-1 flex-col overflow-hidden rounded-[10px] border border-black/[0.08] bg-white px-[30px] py-[26px]">
          {page === "lang" && (
            <div>
              <h1 className="text-[22px] font-semibold leading-tight text-[#1D1D1F]">
                {t.langTitle}
              </h1>
              <p className="mt-[10px] text-[13px] leading-relaxed text-[#6E6E73]">
                {t.langSub}
              </p>
              <div className="mt-[18px] grid grid-cols-2 gap-x-4 gap-y-1.5">
                {(
                  [
                    { code: "th", label: "ภาษาไทย (Thai)" },
                    { code: "en", label: "English" },
                  ] as const
                ).map((item) => {
                  const sel = lang === item.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setLang(item.code)}
                      className={`flex items-center justify-between rounded-[7px] px-3 py-2 text-[13.5px] font-medium transition-colors cursor-pointer ${
                        sel
                          ? "bg-[#0A84FF] text-white"
                          : "text-[#1D1D1F] hover:bg-[#F5F5F7]"
                      }`}
                    >
                      <span>{item.label}</span>
                      {sel && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {page === "home" && (
            <div>
              <h1 className="text-[22px] font-semibold leading-tight text-[#1D1D1F]">
                {t.homeTitle}
              </h1>
              <p className="mt-[10px] text-[13.5px] text-[#1D1D1F]">
                {t.homeSub}
              </p>
              <div className="mt-[16px] space-y-[12px]">
                <RadioCard
                  title={t.homeUpdate}
                  desc={t.homeUpdateDesc}
                  selected={homeChoice === 0}
                  onClick={() => setHomeChoice(0)}
                />
                <RadioCard
                  title={t.homeChange}
                  desc={t.homeChangeDesc}
                  selected={homeChoice === 1}
                  onClick={() => setHomeChoice(1)}
                />
                <RadioCard
                  title={t.homeUninstall}
                  desc={t.homeUninstallDesc}
                  selected={homeChoice === 2}
                  onClick={() => setHomeChoice(2)}
                />
              </div>
            </div>
          )}

          {page === "intro" && (
            <div className="space-y-3.5">
              <h1 className="text-[22px] font-semibold leading-tight text-[#1D1D1F]">
                {t.introTitle}
              </h1>
              <p className="text-[13.5px] leading-relaxed text-[#1D1D1F]">
                {t.introP1}
              </p>
              <p className="text-[13.5px] leading-relaxed text-[#1D1D1F]">
                {t.introP2}
              </p>
              <p className="pt-1 text-[12px] text-[#6E6E73]">{t.introVer}</p>
              <p className="pt-2 text-[11.5px] leading-relaxed text-[#6E6E73]">
                {t.introFoot}
              </p>
            </div>
          )}

          {page === "type" && (
            <div>
              <h1 className="text-[22px] font-semibold leading-tight text-[#1D1D1F]">
                {t.typeTitle}
              </h1>
              <div className="mt-[16px] grid grid-cols-2 gap-[12px]">
                <RadioCard
                  tall
                  title={t.modeFull}
                  desc={t.modeFullDesc}
                  selected={installMode === 0}
                  onClick={() => {
                    setInstallMode(0);
                    setDesktopShortcut(true);
                    setStartMenuShortcut(true);
                  }}
                />
                <RadioCard
                  tall
                  title={t.modeMinimal}
                  desc={t.modeMinimalDesc}
                  selected={installMode === 1}
                  onClick={() => {
                    setInstallMode(1);
                    setDesktopShortcut(false);
                    setStartMenuShortcut(true);
                  }}
                />
              </div>

              <div className="mt-[18px] space-y-[10px]">
                <MacCheckBox
                  label={t.chkDesktop}
                  checked={desktopShortcut}
                  onChange={setDesktopShortcut}
                />
                <MacCheckBox
                  label={t.chkStart}
                  checked={startMenuShortcut}
                  onChange={setStartMenuShortcut}
                />
                <MacCheckBox
                  label={t.chkAutostart}
                  checked={autostart}
                  onChange={setAutostart}
                />
              </div>

              <div className="mt-[16px]">
                <label className="mb-1 block text-[11.5px] font-medium text-[#6E6E73]">
                  {t.folderLabel}
                </label>
                <input
                  type="text"
                  value={installDir}
                  onChange={(e) => setInstallDir(e.target.value)}
                  className="h-[32px] w-full rounded-[6px] border border-black/15 bg-[#F5F5F7]/70 px-2.5 font-mono text-[11.5px] text-[#1D1D1F] focus:border-[#0A84FF] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          )}

          {page === "uninstall" && (
            <div className="space-y-4">
              <h1 className="text-[22px] font-semibold leading-tight text-[#1D1D1F]">
                {t.uninstTitle}
              </h1>
              <p className="text-[13.5px] leading-relaxed text-[#1D1D1F]">
                {t.uninstP1}
              </p>
            </div>
          )}

          {page === "work" && (
            <div>
              <h1 className="text-[22px] font-semibold leading-tight text-[#1D1D1F]">
                {flow === "uninstall" ? t.uninstallingTitle : t.installingTitle}
              </h1>
              <div className="mt-[48px] h-[8px] w-full overflow-hidden rounded-[4px] bg-black/[0.08]">
                <div
                  className="h-full rounded-[4px] bg-[#0A84FF] transition-all duration-300"
                  style={{ width: `${Math.max(8, progress)}%` }}
                />
              </div>
              <p className="mt-[14px] text-[12.5px] text-[#6E6E73]">
                {statusMsg || "..."}
              </p>
            </div>
          )}

          {page === "done" && (
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <div
                className={`flex h-[68px] w-[68px] items-center justify-center rounded-full text-white ${
                  workOk ? "bg-[#30D158]" : "bg-[#FF453A]"
                }`}
              >
                {workOk ? (
                  <Check className="h-9 w-9 stroke-[3.5]" />
                ) : (
                  <X className="h-9 w-9 stroke-[3.5]" />
                )}
              </div>
              <h1 className="mt-[22px] text-[20px] font-semibold text-[#1D1D1F]">
                {!workOk
                  ? t.doneErrorTitle
                  : flow === "uninstall"
                    ? t.doneUninstallTitle
                    : t.doneInstallTitle}
              </h1>
              <p className="mt-[10px] max-w-md text-[13px] text-[#6E6E73]">
                {!workOk
                  ? errorMsg
                  : flow === "uninstall"
                    ? t.doneUninstallSub
                    : t.doneInstallSub}
              </p>
              {workOk && flow === "install" && (
                <div className="mt-[22px]">
                  <MacCheckBox
                    label={t.launchNow}
                    checked={launchAfter}
                    onChange={setLaunchAfter}
                  />
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Exact WacOSSetup 64px Bottom Bar with 120x30 rounded-6 buttons */}
      <footer className="flex h-[64px] shrink-0 items-center justify-end gap-[10px] pr-[22px]">
        {showBack && (
          <button
            type="button"
            onClick={handleBack}
            className="h-[30px] w-[120px] rounded-[6px] border border-black/[0.12] bg-white text-[13px] font-normal text-[#1D1D1F] hover:bg-[#E6E6EA] active:bg-[#D4D4D8] cursor-pointer"
          >
            {t.back}
          </button>
        )}
        <button
          type="button"
          disabled={page === "work"}
          onClick={handleNext}
          className="h-[30px] w-[120px] rounded-[6px] bg-[#0A84FF] text-[13px] font-medium text-white hover:bg-[#2B95FF] active:bg-[#0060DF] disabled:bg-[#8E8E93]/50 disabled:cursor-not-allowed cursor-pointer"
        >
          {nextLabel}
        </button>
      </footer>
    </div>
  );
}
