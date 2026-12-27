import type { BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq } from "drizzle-orm";
import type { getDb } from "../db/index.ts";
import * as schema from "../db/schema.ts";
import type { GirisAyari } from "./ayar.ts";

const GUN = 60 * 60 * 24;

/** Better Auth ayarları. Uygulama ve testler aynı ayarları kullanır, yalnızca anahtar ve veritabanı değişir. */
export function girisSecenekleri(ayar: GirisAyari, db: ReturnType<typeof getDb>) {
  return {
    baseURL: ayar.adres,
    secret: ayar.anahtar,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    // Tek giriş yolu Google'dır. İstenen izinler varsayılandır: openid, email, profile.
    emailAndPassword: { enabled: false },
    socialProviders: {
      google: {
        clientId: ayar.googleId,
        clientSecret: ayar.googleGizli,
        includeGrantedScopes: false,
        prompt: "select_account",
      },
    },
    user: {
      additionalFields: {
        // Yalnızca kendi kodumuz yazar (app/ad-eylemleri.ts), Better Auth istekle gelen değeri kabul etmez.
        confirmedName: { type: "string", required: false, input: false },
        // Yalnızca yönetici komutu yazar (giris/yonetici-komutu.ts).
        isAdmin: { type: "boolean", required: false, input: false },
      },
    },
    account: { updateAccountOnSignIn: false },
    // Çerez sayfa açılırken yenilenemez, bu yüzden oturum uzatılmaz: 30 günde bir yeniden girilir.
    session: { expiresIn: 30 * GUN, disableSessionRefresh: true },
    onAPIError: { errorURL: "/giris" },
    databaseHooks: {
      account: {
        create: {
          // Google adına işlem yapmıyoruz, bu yüzden Google'ın verdiği anahtarlar saklanmaz.
          before: async (hesap) => ({
            data: {
              ...hesap,
              accessToken: null,
              refreshToken: null,
              idToken: null,
              accessTokenExpiresAt: null,
              refreshTokenExpiresAt: null,
            },
          }),
        },
      },
      session: {
        create: {
          after: async (oturum) => {
            await db
              .update(schema.user)
              .set({ lastLoginAt: new Date() })
              .where(eq(schema.user.id, oturum.userId));
          },
        },
      },
    },
  } satisfies BetterAuthOptions;
}
