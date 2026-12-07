export interface PublicEnv {
  supabaseUrl: string;
  supabaseAnonKey: string;
  appUrl: string;
}

export interface ServerEnv extends PublicEnv {
  supabaseServiceRoleKey: string;
  settingsEncryptionKey: string;
  googleDriveOAuthClientId: string;
  googleDriveOAuthClientSecret: string;
  googleDriveOAuthRefreshToken: string;
  googleDriveServiceAccountJson: string;
  googleDriveFolderId: string;
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  return (
    url.length > 0 &&
    anon.length > 0 &&
    !url.includes("your-project-ref") &&
    !anon.includes("your-supabase-anon-key")
  );
}

export function getPublicEnv(): PublicEnv {
  return {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "",
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "",
    appUrl:
      process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "") ||
      "http://localhost:3000",
  };
}

export function getServerEnv(): ServerEnv {
  const pub = getPublicEnv();
  return {
    ...pub,
    supabaseServiceRoleKey:
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "",
    settingsEncryptionKey:
      process.env.SETTINGS_ENCRYPTION_KEY?.trim() ?? "",
    googleDriveOAuthClientId:
      process.env.GOOGLE_DRIVE_OAUTH_CLIENT_ID?.trim() ?? "",
    googleDriveOAuthClientSecret:
      process.env.GOOGLE_DRIVE_OAUTH_CLIENT_SECRET?.trim() ?? "",
    googleDriveOAuthRefreshToken:
      process.env.GOOGLE_DRIVE_OAUTH_REFRESH_TOKEN?.trim() ?? "",
    googleDriveServiceAccountJson:
      process.env.GOOGLE_DRIVE_SERVICE_ACCOUNT_JSON?.trim() ?? "",
    googleDriveFolderId: process.env.GOOGLE_DRIVE_FOLDER_ID?.trim() ?? "",
  };
}
