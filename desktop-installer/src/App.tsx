import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Check, CheckCircle2, FolderOpen, Rocket, ShieldCheck, Sparkles } from "lucide-react";

type Lang = "th" | "en";

const TEXT = {
  th: {
    winTitle: "ติดตั้ง Sun City",
    steps: ["ภาษา", "แนะนำโปรแกรม", "รูปแบบการติดตั้ง", "กำลังติดตั้ง", "สรุปผล"],
    langTitle: "เลือกภาษา",
    langSub: "ตัวติดตั้งและโปรแกรม Sun City จะใช้ภาษานี้ สามารถเปลี่ยนได้ภายหลัง",
    introTitle: "ยินดีต้อนรับสู่ Sun City",
    introSub: "ระบบบริหารจัดการข้อเสนอ แจ้งบั๊ก และสนทนาแบบ Real-time สำหรับทีม Admin และ Developer",
    introBullets: [
      "โปรแกรม Desktop เขียนด้วย Rust (Tauri v2) เปิดเร็ว 0ms",
      "ย่อลง System Tray มุมขวาล่าง รันรับแจ้งเตือนเบื้องหลังได้ตลอด",
      "อัปเดตเวอร์ชันใหม่อัตโนมัติ (Signed Auto-Updater)",
    ],
    typeTitle: "รูปแบบการติดตั้ง",
    typeSub: "เลือกโฟลเดอร์ปลายทางและตัวเลือกชอร์ตคัตสำหรับการติดตั้ง",
    folderLabel: "โฟลเดอร์ติดตั้ง",
    desktopShortcut: "สร้างไอคอนบนหน้าจอ (Desktop Shortcut)",
    startMenuShortcut: "เพิ่มในเมนู Start (Start Menu)",
    installingTitle: "กำลังติดตั้ง Sun City",
    installingSub: "กรุณารอสักครู่ ระบบกำลังคัดลอกไฟล์และสร้างชอร์ตคัต...",
    summaryTitle: "ติดตั้งเสร็จสมบูรณ์!",
    summarySub: "Sun City - Developer Feedback พร้อมใช้งานบนเครื่องของคุณแล้ว",
    back: "ย้อนกลับ",
    continue: "ดำเนินการต่อ",
    install: "ติดตั้งเลย",
    close: "ปิดหน้าต่าง",
    openApp: "เปิด Sun City ทันที",
  },
  en: {
    winTitle: "Install Sun City",
    steps: ["Language", "Introduction", "Installation Type", "Installation", "Summary"],
    langTitle: "Choose a Language",
    langSub: "The installer and Sun City will use this language.",
    introTitle: "Welcome to Sun City",
    introSub: "Private FiveM Admin & Developer Feedback Hub built with Rust.",
    introBullets: [
      "Standalone Rust (Tauri v2) Desktop App — instant 0ms UI",
      "Minimize to System Tray to stay online in the background",
      "Built-in Signed Auto-Updater for seamless upgrades",
    ],
    typeTitle: "Installation Type",
    typeSub: "Confirm destination folder and shortcut options.",
    folderLabel: "Destination Folder",
    desktopShortcut: "Create Desktop Shortcut",
    startMenuShortcut: "Create Start Menu Shortcut",
    installingTitle: "Installing Sun City",
    installingSub: "Please wait while Sun City is being installed...",
    summaryTitle: "Installation was successful",
    summarySub: "Sun City - Developer Feedback is ready to use on your computer.",
    back: "Go Back",
    continue: "Continue",
    install: "Install",
    close: "Close",
    openApp: "Open Sun City",
  },
} as const;

export function App() {
  const [lang, setLang] = useState<Lang>("th");
  const [step, setStep] = useState<number>(0);
  const [installDir, setInstallDir] = useState("");
  const [desktopShortcut, setDesktopShortcut] = useState(true);
  const [startMenuShortcut, setStartMenuShortcut] = useState(true);
  const [progress, setProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState("");
  const [installedExe, setInstalledExe] = useState("");
  const [error, setError] = useState<string | null>(null);

  const t = TEXT[lang];

  useEffect(() => {
    void invoke<string>("get_default_install_dir")
      .then(setInstallDir)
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

  const runInstall = async () => {
    setStep(3);
    setError(null);
    setProgress(10);
    try {
      const exePath = await invoke<string>("install_suncity", {
        installDir,
        createDesktopShortcut: desktopShortcut,
        createStartMenuShortcut: startMenuShortcut,
      });
      setInstalledExe(exePath);
      setProgress(100);
      setTimeout(() => setStep(4), 450);
    } catch (err) {
      setError(typeof err === "string" ? err : "Installation failed");
    }
  };

  const win = getCurrentWindow();

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#ECECEF] text-[#1D1D1F]">
      {/* macOS-style Titlebar */}
      <header
        data-tauri-drag-region
        className="relative flex h-11 shrink-0 items-center justify-center px-4"
      >
        <div className="absolute left-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => void invoke("close_installer")}
            title="Close"
            className="h-3 w-3 rounded-full bg-[#FF5F56] border border-[#E0443E] hover:brightness-95 cursor-pointer"
          />
          <button
            type="button"
            onClick={() => void win.minimize()}
            title="Minimize"
            className="h-3 w-3 rounded-full bg-[#FFBD2E] border border-[#DEA123] hover:brightness-95 cursor-pointer"
          />
          <span className="h-3 w-3 rounded-full bg-[#D1D1D6] border border-[#C2C2C7]" />
        </div>
        <span
          data-tauri-drag-region
          className="text-[13px] font-semibold tracking-[-0.01em] text-[#1D1D1F]"
        >
          {t.winTitle}
        </span>
      </header>

      {/* Main Two-Column Body */}
      <div className="flex min-h-0 flex-1 px-5 pb-3 pt-1 gap-5">
        {/* Left macOS Stepper Sidebar */}
        <aside className="flex w-[185px] shrink-0 flex-col pt-3">
          <div className="mb-7 flex justify-center">
            <img
              src="/logo.jpg"
              alt="Sun City RP"
              className="h-[74px] w-[74px] rounded-[18px] border border-[#D2D2D7] bg-black object-cover shadow-[0_6px_18px_rgba(0,0,0,0.14)]"
            />
          </div>

          <ol className="space-y-3 pl-2">
            {t.steps.map((label, idx) => {
              const isCurrent = idx === step;
              const isDone = idx < step;
              return (
                <li key={label} className="flex items-center gap-2.5 text-[13px]">
                  {isDone ? (
                    <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#34C759] text-white">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                  ) : isCurrent ? (
                    <span className="h-3 w-3 rounded-full bg-[#007AFF] ring-3 ring-[#007AFF]/20" />
                  ) : (
                    <span className="h-3 w-3 rounded-full border border-[#B0B0B5] bg-transparent" />
                  )}
                  <span
                    className={
                      isCurrent
                        ? "font-semibold text-[#1D1D1F]"
                        : isDone
                          ? "font-medium text-[#3A3A3C]"
                          : "text-[#86868B]"
                    }
                  >
                    {label}
                  </span>
                </li>
              );
            })}
          </ol>
        </aside>

        {/* Right White Content Card */}
        <main className="flex flex-1 flex-col overflow-hidden rounded-[14px] border border-[#DCDCE0] bg-white p-7 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
          {step === 0 && (
            <div className="space-y-4">
              <div>
                <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
                  {t.langTitle}
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">
                  {t.langSub}
                </p>
              </div>
              <div className="space-y-1.5 pt-2">
                {(
                  [
                    { code: "th", name: "ภาษาไทย (Thai)" },
                    { code: "en", name: "English" },
                  ] as const
                ).map((item) => {
                  const selected = lang === item.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setLang(item.code)}
                      className={`flex w-full items-center justify-between rounded-[9px] px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                        selected
                          ? "bg-[#007AFF] text-white"
                          : "text-[#1D1D1F] hover:bg-[#F5F5F7]"
                      }`}
                    >
                      <span>{item.name}</span>
                      {selected && <Check className="h-4 w-4" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
                  {t.introTitle}
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">
                  {t.introSub}
                </p>
              </div>
              <div className="space-y-2.5 pt-2">
                {t.introBullets.map((b) => (
                  <div
                    key={b}
                    className="flex items-start gap-2.5 rounded-[10px] bg-[#F5F5F7]/80 px-3.5 py-2.5 text-xs text-[#1D1D1F]"
                  >
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                    <span>{b}</span>
                  </div>
                ))}
              </div>
              <p className="flex items-center gap-1.5 pt-1 text-[11px] text-[#86868B]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#34C759]" />
                Sun City - Developer Feedback v1.0.2 · Verified Rust Desktop App
              </p>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
                  {t.typeTitle}
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">
                  {t.typeSub}
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
                  <FolderOpen className="h-3.5 w-3.5 text-[#007AFF]" />
                  {t.folderLabel}
                </label>
                <input
                  type="text"
                  value={installDir}
                  onChange={(e) => setInstallDir(e.target.value)}
                  className="h-9 w-full rounded-[9px] border border-[#D2D2D7] bg-[#F5F5F7]/50 px-3 text-xs font-mono text-[#1D1D1F] focus:border-[#007AFF] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2.5 text-xs font-medium text-[#1D1D1F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={desktopShortcut}
                    onChange={(e) => setDesktopShortcut(e.target.checked)}
                    className="h-4 w-4 accent-[#007AFF]"
                  />
                  {t.desktopShortcut}
                </label>
                <label className="flex items-center gap-2.5 text-xs font-medium text-[#1D1D1F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={startMenuShortcut}
                    onChange={(e) => setStartMenuShortcut(e.target.checked)}
                    className="h-4 w-4 accent-[#007AFF]"
                  />
                  {t.startMenuShortcut}
                </label>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="flex flex-1 flex-col justify-center space-y-5">
              <div>
                <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
                  {t.installingTitle}
                </h1>
                <p className="mt-1 text-xs text-[#6E6E73]">{t.installingSub}</p>
              </div>
              {error ? (
                <div className="rounded-[10px] border border-[#FF3B30]/30 bg-[#FF3B30]/10 p-3.5 text-xs text-[#D70015]">
                  {error}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex justify-between text-xs text-[#6E6E73]">
                    <span>{statusMsg || "..."}</span>
                    <span className="font-semibold text-[#007AFF]">{progress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5E5EA]">
                    <div
                      className="h-full rounded-full bg-[#007AFF] transition-all duration-300"
                      style={{ width: `${Math.max(8, progress)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 4 && (
            <div className="flex flex-1 flex-col items-center justify-center text-center space-y-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#34C759]/12 text-[#34C759]">
                <CheckCircle2 className="h-9 w-9" />
              </div>
              <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#1D1D1F]">
                {t.summaryTitle}
              </h1>
              <p className="max-w-sm text-xs leading-relaxed text-[#6E6E73]">
                {t.summarySub}
              </p>
            </div>
          )}
        </main>
      </div>

      {/* Bottom macOS Action Bar */}
      <footer className="flex h-14 shrink-0 items-center justify-end gap-2.5 px-5">
        {step > 0 && step < 3 && (
          <button
            type="button"
            onClick={() => setStep((s) => s - 1)}
            className="h-8 rounded-[8px] border border-[#D2D2D7] bg-white px-4 text-xs font-medium text-[#1D1D1F] shadow-xs hover:bg-[#F5F5F7] cursor-pointer"
          >
            {t.back}
          </button>
        )}

        {step < 2 && (
          <button
            type="button"
            onClick={() => setStep((s) => s + 1)}
            className="h-8 rounded-[8px] bg-[#007AFF] px-5 text-xs font-semibold text-white shadow-[0_1px_3px_rgba(0,122,255,0.35)] hover:bg-[#0066D6] cursor-pointer"
          >
            {t.continue}
          </button>
        )}

        {step === 2 && (
          <button
            type="button"
            onClick={() => void runInstall()}
            className="h-8 rounded-[8px] bg-[#007AFF] px-5 text-xs font-semibold text-white shadow-[0_1px_3px_rgba(0,122,255,0.35)] hover:bg-[#0066D6] cursor-pointer"
          >
            {t.install}
          </button>
        )}

        {step === 3 && error && (
          <button
            type="button"
            onClick={() => setStep(2)}
            className="h-8 rounded-[8px] bg-[#007AFF] px-5 text-xs font-semibold text-white cursor-pointer"
          >
            {t.back}
          </button>
        )}

        {step === 4 && (
          <>
            <button
              type="button"
              onClick={() => void invoke("close_installer")}
              className="h-8 rounded-[8px] border border-[#D2D2D7] bg-white px-4 text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] cursor-pointer"
            >
              {t.close}
            </button>
            <button
              type="button"
              onClick={() =>
                void invoke("launch_installed_app", { exePath: installedExe })
              }
              className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-[#007AFF] px-5 text-xs font-semibold text-white shadow-[0_1px_3px_rgba(0,122,255,0.35)] hover:bg-[#0066D6] cursor-pointer"
            >
              <Rocket className="h-3.5 w-3.5" /> {t.openApp}
            </button>
          </>
        )}
      </footer>
    </div>
  );
}
