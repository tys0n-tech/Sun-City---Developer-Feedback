# Sun City - Developer Feedback (Rust / Tauri v2 Desktop App)

โปรแกรม Desktop แบบ Standalone เขียนแกนหลักด้วย **Rust (Tauri v2)** + หน้าจอ Apple UI ฝังอยู่ใน `.exe` คุยตรงกับ **Supabase** โดยไม่ต้องพึ่ง Vercel

## ฟีเจอร์หลัก
- **0ms Local UI**: หน้าจอทั้งหมดฝังอยู่ใน `.exe` เปิดและสลับหน้าได้ทันที
- **System Tray**: กดปิด (`X`) จะย่อลงมุมขวาล่างไม่ปิดโปรแกรม คลิกซ้ายที่ไอคอน Tray เพื่อเปิดกลับขึ้นมาทันที หรือคลิกขวาเพื่อออกจากโปรแกรม
- **Single Instance**: กดเปิด `.exe` ซ้ำจะดึงหน้าต่างเดิมขึ้นมา
- **ความปลอดภัยสูงสุด**: ใช้เฉพาะ `VITE_SUPABASE_ANON_KEY` + User JWT + RLS (ไม่มี `SERVICE_ROLE_KEY` ฝังใน `.exe`) และแยกงาน Super Admin ไปรันบน Supabase Edge Function (`supabase/functions/admin-users`)

## ขั้นตอนเตรียม Supabase (ทำครั้งเดียว)
1. รัน SQL Migration `supabase/migrations/0006_desktop_rls_and_rpcs.sql` ใน Supabase SQL Editor
2. (สำหรับ Super Admin สร้าง/รีเซ็ตรหัสสมาชิกจากในโปรแกรม) Deploy Edge Function:
   ```bash
   supabase functions deploy admin-users
   ```

## วิธี Build ไฟล์ `.exe` / `.msi`
### วิธีที่ 1: Build อัตโนมัติผ่าน GitHub Actions (แนะนำ ไม่ต้องลง Rust ในเครื่อง)
1. ไปที่ GitHub Repo → **Settings → Secrets and variables → Actions**
2. เพิ่ม 2 Secrets:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. ไปที่แท็บ **Actions → Build Windows Desktop App (Rust / Tauri v2) → Run workflow**
4. รอ ~4 นาที แล้วดาวน์โหลดไฟล์ `SunCity-Developer-Feedback-Windows-Installer` (`.exe` และ `.msi`) ไปแจกทีมได้เลย!

### วิธีที่ 2: Build ในเครื่อง Windows เอง
1. ติดตั้ง [Rust (rustup)](https://rustup.rs/) และ [Visual Studio C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/)
2. คัดลอก `.env.example` เป็น `.env` แล้วใส่ `VITE_SUPABASE_URL` และ `VITE_SUPABASE_ANON_KEY`
3. รันคำสั่ง:
   ```bash
   cd desktop
   pnpm install
   pnpm tauri:build
   ```
   ไฟล์ติดตั้งจะอยู่ที่ `desktop/src-tauri/target/release/bundle/nsis/` และ `msi/`
