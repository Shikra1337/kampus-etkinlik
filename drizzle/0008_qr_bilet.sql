-- Rastgele 8 karakter. gen_random_uuid() güvenli rastgeledir, ilk 8 hanesinin 32 biti de rastgeledir.
-- 0/O ve 1/I/L yoktur (bilet/kodlar.ts). Kullanılan bir kod çıkarsa yenisini dener.
CREATE FUNCTION "ticket_new_short_code"() RETURNS text LANGUAGE plpgsql VOLATILE AS $$
DECLARE
	yeni text;
BEGIN
	LOOP
		SELECT string_agg(substr('23456789ABCDEFGHJKMNPQRSTUVWXYZ', 1 + (('x' || left(gen_random_uuid()::text, 8))::bit(32)::bigint % 31)::int, 1), '')
			INTO yeni FROM generate_series(1, 8);
		EXIT WHEN NOT EXISTS (SELECT 1 FROM "ticket" WHERE "short_code" = yeni);
	END LOOP;
	RETURN yeni;
END;
$$;--> statement-breakpoint
-- Tablo bu satırdan migration bitene kadar kilitlidir. O sırada kaydolan bekler, sonra varsayılanlarla kod alır.
ALTER TABLE "ticket" ADD COLUMN "qr_token" text;--> statement-breakpoint
ALTER TABLE "ticket" ADD COLUMN "short_code" text;--> statement-breakpoint
ALTER TABLE "ticket" ALTER COLUMN "qr_token" SET DEFAULT encode(substr(sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())), 1, 20), 'hex');--> statement-breakpoint
ALTER TABLE "ticket" ALTER COLUMN "short_code" SET DEFAULT ticket_new_short_code();--> statement-breakpoint
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_qr_token_unique" UNIQUE("qr_token");--> statement-breakpoint
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_short_code_unique" UNIQUE("short_code");--> statement-breakpoint
-- Eski biletler. Fonksiyon aynı komutta az önce verilen kodları da görür.
UPDATE "ticket" SET "qr_token" = DEFAULT, "short_code" = DEFAULT;--> statement-breakpoint
ALTER TABLE "ticket" ALTER COLUMN "qr_token" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "ticket" ALTER COLUMN "short_code" SET NOT NULL;
