"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { guvenliDonus } from "../../giris/donus.ts";
import { getGiris } from "../../giris/index.ts";

export async function googleIleGir(form: FormData) {
  const donus = guvenliDonus(form.get("donus"));
  const sonuc = await getGiris()?.api.signInSocial({
    body: {
      provider: "google",
      callbackURL: donus,
      errorCallbackURL: `/giris?donus=${encodeURIComponent(donus)}`,
    },
    headers: await headers(),
  });
  redirect(sonuc?.url ?? "/giris");
}

export async function cikisYap() {
  await getGiris()?.api.signOut({ headers: await headers() });
  redirect("/");
}
