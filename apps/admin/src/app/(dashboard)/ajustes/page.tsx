import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getBusinessProfile } from "@/lib/quote-data";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ProfileForm } from "./profile-form";
import { isGoogleConfigured } from "@/lib/google/client";
import { folderUrl, getDriveConnection, isDriveConfigured } from "@/lib/google/drive";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { getCalendarConnection, isCalendarConfigured } from "@/lib/google/calendar";
import { disconnectGoogleCalendar, disconnectGoogleDrive } from "./drive-actions";
import { isInstagramConfigured } from "@/lib/social/instagram";
import { getConnection, isTikTokConfigured } from "@/lib/social/tiktok";
import { buttonClass } from "@/components/ui/form";
import { formatDate } from "@/lib/format";
import { NOTIFICATION_TYPES, isTelegramConfigured, type NotificationType } from "@/lib/notifications";
import { TestTelegramButton, TypeToggle } from "./telegram-settings";
import { NotificationIcon } from "@/components/notification-icon";

export const metadata: Metadata = { title: "Ajustes" };

const TIKTOK_MESSAGES: Record<string, { tone: "green" | "red"; text: string }> = {
  conectado: { tone: "green", text: "TikTok quedó conectado." },
  cancelado: { tone: "red", text: "Cancelaste la autorización en TikTok." },
  "estado-invalido": { tone: "red", text: "La solicitud expiró o no es válida. Vuelve a intentarlo." },
  "sin-credenciales": { tone: "red", text: "Faltan las credenciales de la app de TikTok (TIKTOK_CLIENT_KEY / SECRET)." },
  error: { tone: "red", text: "TikTok rechazó la conexión. Revisa que tu cuenta sea usuario de prueba del Sandbox." },
};

const DRIVE_MESSAGES: Record<string, { tone: "green" | "red"; text: string }> = {
  conectado: { tone: "green", text: "Google Drive quedó conectado. Las imágenes del calendario se guardarán en la carpeta «tapias.dev» (Historias y Posts)." },
  cancelado: { tone: "red", text: "Cancelaste la autorización en Google." },
  "estado-invalido": { tone: "red", text: "La solicitud expiró o no es válida. Vuelve a intentarlo." },
  "sin-credenciales": { tone: "red", text: "Faltan las credenciales de Google (GOOGLE_OAUTH_CLIENT_ID / SECRET)." },
  error: { tone: "red", text: "Google rechazó la conexión. Revisa que concediste el permiso de Drive e inténtalo de nuevo." },
};

const CALENDAR_MESSAGES: Record<string, { tone: "green" | "red"; text: string }> = {
  ...DRIVE_MESSAGES,
  conectado: { tone: "green", text: "Google Calendar quedó conectado. Las videollamadas de la web se agendan solas, con enlace de Meet." },
  error: { tone: "red", text: "Google rechazó la conexión. Marca los dos permisos de Calendar y revisa que la migración 0011 esté aplicada." },
};

export default async function SettingsPage({ searchParams }: PageProps<"/ajustes">) {
  const { tiktok: tiktokStatus, drive: driveStatus, calendar: calendarStatus } = await searchParams;
  const supabase = await createClient();
  const [profile, tiktok, { data: settings }, drive, calendar] = await Promise.all([
    getBusinessProfile(supabase),
    isTikTokConfigured() ? getConnection() : Promise.resolve(null),
    supabase.from("notification_settings").select("type, telegram"),
    isDriveConfigured() ? getDriveConnection() : Promise.resolve(null),
    isCalendarConfigured() ? getCalendarConnection() : Promise.resolve(null),
  ]);
  const telegramOff = new Set((settings ?? []).filter((s) => s.telegram === false).map((s) => s.type as string));
  const telegram = isTelegramConfigured();
  const message =
    typeof calendarStatus === "string"
      ? CALENDAR_MESSAGES[calendarStatus]
      : typeof driveStatus === "string"
      ? DRIVE_MESSAGES[driveStatus]
      : typeof tiktokStatus === "string"
        ? TIKTOK_MESSAGES[tiktokStatus]
        : undefined;

  return (
    <>
      <PageHeader title="Ajustes" description="Tus datos como emisor e integraciones." />

      <Card title="Perfil del emisor" className="mb-6">
        <p className="-mt-1 mb-5 text-sm text-muted-foreground">Aparece en el encabezado de tus presupuestos.</p>
        <ProfileForm profile={profile} />
      </Card>

      <Card title="Notificaciones" className="mb-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span>
            Telegram{" "}
            <Badge tone={telegram ? "green" : "neutral"}>{telegram ? "Conectado" : "Sin configurar"}</Badge>
          </span>
          {telegram ? (
            <TestTelegramButton />
          ) : (
            <span className="text-xs text-muted-foreground">Faltan TELEGRAM_BOT_TOKEN y TELEGRAM_CHAT_ID</span>
          )}
        </div>
        <ul className="divide-y divide-border text-sm">
          {(Object.keys(NOTIFICATION_TYPES) as NotificationType[]).map((t) => (
            <li key={t} className="flex items-center justify-between gap-3 py-3">
              <span className="flex min-w-0 items-start gap-3">
                <NotificationIcon type={t} />
                <span className="min-w-0">
                  {NOTIFICATION_TYPES[t].label}
                  <span className="block text-xs text-muted-foreground">{NOTIFICATION_TYPES[t].description}</span>
                </span>
              </span>
              <TypeToggle type={t} label={NOTIFICATION_TYPES[t].label} enabled={!telegramOff.has(t)} disabled={!telegram} />
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">Todas quedan siempre en la campana de Notificaciones; aquí eliges cuáles llegan también a Telegram.</p>
      </Card>

      <Card title="Integraciones" className="scroll-mt-24">
        <div id="integraciones" />
        {message && (
          <p
            role="status"
            className={`mb-3 rounded-md px-3 py-2 text-sm ${message.tone === "green" ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}
          >
            {message.text}
          </p>
        )}
        <ul className="divide-y divide-border text-sm">
          <li className="flex items-center justify-between gap-4 py-3">
            <span>Google Analytics 4 + Search Console</span>
            <Badge tone={isGoogleConfigured() ? "green" : "neutral"}>{isGoogleConfigured() ? "Conectado" : "Sin configurar"}</Badge>
          </li>
          <li className="flex items-center justify-between gap-4 py-3">
            <span>Instagram <span className="text-muted-foreground">· token de sistema, no caduca</span></span>
            <Badge tone={isInstagramConfigured() ? "green" : "neutral"}>{isInstagramConfigured() ? "Conectado" : "Sin configurar"}</Badge>
          </li>
          <li className="flex flex-wrap items-center justify-between gap-4 py-3">
            <span>
              TikTok
              {tiktok && (
                <span className="text-muted-foreground">
                  {" "}· {tiktok.account_name ?? "cuenta conectada"} · desde {formatDate(tiktok.connected_at)} · reconexión antes del{" "}
                  {formatDate(tiktok.refresh_expires_at)}
                </span>
              )}
            </span>
            {!isTikTokConfigured() ? (
              <Badge tone="neutral">Sin credenciales</Badge>
            ) : (
              <span className="flex w-full items-center gap-2 sm:w-auto">
                {tiktok && <Badge tone="green">Conectado</Badge>}
                <a href="/api/integrations/tiktok/connect" className={buttonClass(tiktok ? "secondary" : "primary", "ml-auto h-11 sm:ml-0 sm:h-9")}>
                  {tiktok ? "Reconectar" : "Conectar TikTok"}
                </a>
              </span>
            )}
          </li>
          <li className="flex flex-wrap items-center justify-between gap-4 py-3">
            <span>
              Google Drive <span className="text-muted-foreground">· imágenes y videos del calendario</span>
              {drive && (
                <span className="block text-xs text-muted-foreground">
                  {drive.account_name ?? "cuenta conectada"} · desde {formatDate(drive.connected_at)}
                  {drive.settings?.root_folder_id && (
                    <>
                      {" · "}
                      <a href={folderUrl(drive.settings.root_folder_id)} target="_blank" rel="noreferrer" className="text-brand hover:underline">
                        abrir «tapias.dev»
                      </a>
                    </>
                  )}
                </span>
              )}
            </span>
            {!isDriveConfigured() ? (
              <Badge tone="neutral">Sin credenciales</Badge>
            ) : (
              <span className="flex w-full items-center gap-2 sm:w-auto">
                {drive && <Badge tone="green">Conectado</Badge>}
                {drive && (
                  <form action={disconnectGoogleDrive} className="ml-auto sm:ml-0">
                    <ConfirmButton
                      variant="ghost"
                      message="¿Desconectar Google Drive?"
                      description="Tus archivos se quedan en la carpeta «tapias.dev» de tu Drive; solo dejarás de verlos y subirlos desde el admin. Puedes volver a conectarlo cuando quieras."
                    >
                      Desconectar
                    </ConfirmButton>
                  </form>
                )}
                <a href="/api/integrations/google-drive/connect" className={buttonClass(drive ? "secondary" : "primary", drive ? "h-11 sm:h-9" : "ml-auto h-11 sm:ml-0 sm:h-9")}>
                  {drive ? "Reconectar" : "Conectar Google Drive"}
                </a>
              </span>
            )}
          </li>
          <li className="flex flex-wrap items-center justify-between gap-4 py-3">
            <span>
              Google Calendar <span className="text-muted-foreground">· videollamadas de la web con Meet</span>
              {calendar && (
                <span className="block text-xs text-muted-foreground">
                  {calendar.account_name ?? "cuenta conectada"} · desde {formatDate(calendar.connected_at)}
                </span>
              )}
            </span>
            {!isCalendarConfigured() ? (
              <Badge tone="neutral">Sin credenciales</Badge>
            ) : (
              <span className="flex w-full items-center gap-2 sm:w-auto">
                {calendar && <Badge tone="green">Conectado</Badge>}
                {calendar && (
                  <form action={disconnectGoogleCalendar} className="ml-auto sm:ml-0">
                    <ConfirmButton
                      variant="ghost"
                      message="¿Desconectar Google Calendar?"
                      description="Las citas ya creadas se quedan en tu calendario. La web seguirá recibiendo solicitudes, pero tendrás que confirmarlas a mano."
                    >
                      Desconectar
                    </ConfirmButton>
                  </form>
                )}
                <a href="/api/integrations/google-calendar/connect" className={buttonClass(calendar ? "secondary" : "primary", calendar ? "h-11 sm:h-9" : "ml-auto h-11 sm:ml-0 sm:h-9")}>
                  {calendar ? "Reconectar" : "Conectar Google Calendar"}
                </a>
              </span>
            )}
          </li>
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">Paso a paso en apps/admin/docs/integraciones.md</p>
      </Card>
    </>
  );
}
