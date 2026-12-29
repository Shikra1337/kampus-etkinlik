// Tablolar gerektikleri adımda buraya eklenir (SPEC.md, "Tablolar").
import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgTable, primaryKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { Gorunurluk } from "../etkinlik/kurallar.ts";
import type { RenkAnahtari, SekilAnahtari } from "../tasarim/afis-sekilleri.tsx";

const zaman = (ad: string) => timestamp(ad, { withTimezone: true });

// Aşağıdaki dört tablonun alanlarını Better Auth belirler, adları bu yüzden İngilizcedir.

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: zaman("created_at").notNull().defaultNow(),
  updatedAt: zaman("updated_at").notNull().defaultNow(),
  // Bizim alanımız: kişinin onayladığı ad. Boşsa ad henüz onaylanmamıştır. `name` Google'dan gelen addır.
  confirmedName: text("confirmed_name"),
  // Bizim alanımız: yalnızca `npm run yonetici` komutu değiştirir (giris/yonetici-komutu.ts).
  isAdmin: boolean("is_admin").notNull().default(false),
  // Bizim alanımız: 1 yıl girilmeyen hesabı bulmak için (SPEC.md, "Veri ve gizlilik").
  lastLoginAt: zaman("last_login_at").notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    expiresAt: zaman("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: zaman("created_at").notNull().defaultNow(),
    updatedAt: zaman("updated_at").notNull().defaultNow(),
  },
  (tablo) => [index("session_user_id_idx").on(tablo.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // Better Auth bu alanları bekler. Google anahtarlarını saklamadığımız için boş kalırlar.
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: zaman("access_token_expires_at"),
    refreshTokenExpiresAt: zaman("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: zaman("created_at").notNull().defaultNow(),
    updatedAt: zaman("updated_at").notNull().defaultNow(),
  },
  (tablo) => [index("account_user_id_idx").on(tablo.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: zaman("expires_at").notNull(),
    createdAt: zaman("created_at").notNull().defaultNow(),
    updatedAt: zaman("updated_at").notNull().defaultNow(),
  },
  (tablo) => [index("verification_identifier_idx").on(tablo.identifier)],
);

export const club = pgTable("club", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(),
  // Adın harf farkı silinmiş hali (kulup/kurallar.ts). Aynı adla ikinci kulübü veritabanı da engeller.
  nameKey: text("name_key").notNull().unique(),
  posterShape: text("poster_shape").$type<SekilAnahtari>().notNull().default("duz"),
  posterColor: text("poster_color").$type<RenkAnahtari>().notNull().default("mavi"),
  isDemo: boolean("is_demo").notNull().default(false),
});

/** Kulüp yetkilileri. Yetki yalnızca bu satır durdukça vardır. */
export const clubMember = pgTable(
  "club_member",
  {
    clubId: text("club_id")
      .notNull()
      .references(() => club.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (tablo) => [
    primaryKey({ columns: [tablo.clubId, tablo.userId] }),
    index("club_member_user_id_idx").on(tablo.userId),
  ],
);

export const event = pgTable(
  "event",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    // Etkinliği olan kulüp veritabanından silinemez, etkinlikler yanlışlıkla kaybolmaz.
    clubId: text("club_id")
      .notNull()
      .references(() => club.id),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description").notNull(),
    place: text("place").notNull(),
    startsAt: zaman("starts_at").notNull(),
    endsAt: zaman("ends_at").notNull(),
    capacity: integer("capacity").notNull(),
    posterShape: text("poster_shape").$type<SekilAnahtari>().notNull(),
    posterColor: text("poster_color").$type<RenkAnahtari>().notNull(),
    // "Bitti" saklanmaz, bitiş saatinden hesaplanır.
    status: text("status").$type<"taslak" | "yayinda" | "iptal">().notNull().default("taslak"),
    // Her kayıtta bir artar. Eski sürümden başlayan form, yeni halin üzerine yazamaz.
    version: integer("version").notNull().default(1),
    visibility: text("visibility").$type<Gorunurluk>().notNull().default("acik"),
    // Linkli adresin rastgele kodu (etkinlik/islemler.ts). Yalnızca kulübün yetkilisine gösterilir.
    // Etkinlik herkese açık yapılınca da kalır, dağıtılmış linkler normal sayfaya yönlendirilir.
    linkCode: text("link_code").unique(),
    // Yönetici kaldırdıysa doludur ve bir daha boşalmaz. Kaldırılan etkinlik hiçbir adreste açılmaz.
    removedAt: zaman("removed_at"),
    removedBy: text("removed_by").references(() => user.id, { onDelete: "set null" }),
  },
  (tablo) => [
    index("event_club_id_idx").on(tablo.clubId),
    check("event_ends_after_start", sql`${tablo.endsAt} > ${tablo.startsAt}`),
    check("event_capacity_min", sql`${tablo.capacity} >= 1`),
    check("event_link_has_code", sql`${tablo.visibility} <> 'linkle' or ${tablo.linkCode} is not null`),
  ],
);

export const ticket = pgTable(
  "ticket",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    // Bileti olan etkinlik ve hesap veritabanından silinemez. Hesap silinecekse önce biletteki ad ve hesap bağı
    // boşaltılır, yoksa silinen kişinin adı bilette kalırdı.
    eventId: text("event_id")
      .notNull()
      .references(() => event.id),
    userId: text("user_id").references(() => user.id),
    // Kayıt anındaki ad. Kişi adını sonradan değiştirse de bilet değişmez.
    holderName: text("holder_name"),
    status: text("status").$type<"gecerli" | "kullanildi" | "iptal">().notNull().default("gecerli"),
    // Etkinliğin kayıt anındaki yeri ve saatleri. Etkinlik sonradan değişirse fark buradan anlaşılır (SPEC.md, 3.3).
    place: text("place").notNull(),
    startsAt: zaman("starts_at").notNull(),
    endsAt: zaman("ends_at").notNull(),
    // QR'da yalnızca token yazar. Kısa kod, QR okunamazsa elle girilir. İkisi de yalnızca bilet sahibine gösterilir.
    // Uygulama ikisini de kendisi üretir (bilet/kodlar.ts). Varsayılanlar, migration sırasında hâlâ açık olan ve bu
    // alanları bilmeyen eski sürüm içindir. Fonksiyon drizzle/0008_qr_bilet.sql içindedir.
    qrToken: text("qr_token")
      .notNull()
      .unique()
      .default(sql`encode(substr(sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())), 1, 20), 'hex')`),
    shortCode: text("short_code").notNull().unique().default(sql`ticket_new_short_code()`),
    // Kapıda ne zaman ve hangi yetkilinin okuttuğu (kapi/islemler.ts). Kullanılmamış bilette boştur.
    usedAt: zaman("used_at"),
    usedBy: text("used_by").references(() => user.id, { onDelete: "set null" }),
  },
  (tablo) => [
    // Kişinin bir etkinlikte iptal edilmemiş en fazla bir bileti olur. Etkinliğin biletleri de bununla sayılır.
    uniqueIndex("ticket_active_unique")
      .on(tablo.eventId, tablo.userId)
      .where(sql`${tablo.status} <> 'iptal'`),
    index("ticket_user_id_idx").on(tablo.userId),
  ],
);
