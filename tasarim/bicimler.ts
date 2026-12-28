// Birden fazla sayfada kullanılan görünümler (SPEC.md, "Tasarım").

const dugme =
  "inline-flex min-h-12 max-w-full cursor-pointer items-center justify-center gap-3 rounded-full border-2 border-yazi px-6 py-2 text-center font-medium wrap-anywhere disabled:cursor-default disabled:opacity-60";

export const ANA_DUGME = `${dugme} bg-yazi text-white enabled:hover:bg-[#333333] [a&]:hover:bg-[#333333]`;
export const IKINCI_DUGME = `${dugme} bg-white text-yazi enabled:hover:bg-[#f0f0f0] [a&]:hover:bg-[#f0f0f0]`;

/** Kendi satırında duran link. */
export const LINK = "inline-flex min-h-11 min-w-11 items-center underline underline-offset-4";

/** Giriş, ad onayı ve profil gibi tek sütunlu sayfalar. */
export const DAR_SAYFA =
  "mx-auto flex min-h-dvh w-full max-w-md flex-col items-start gap-5 px-5 py-8 md:justify-center";

export const HATA_KUTUSU = "w-full rounded-2xl bg-red-50 px-4 py-3 text-red-800";
export const BASARI_KUTUSU = "w-full rounded-2xl bg-green-50 px-4 py-3 text-green-800";
export const UYARI_KUTUSU = "w-full rounded-2xl bg-amber-100 px-4 py-3 text-amber-950";

/** İptal edilen etkinliğin uyarısı. Etiket afişin üstündedir, beyaz çerçevesi onu her afiş renginden ayırır. */
export const IPTAL_KUTUSU = "w-full rounded-2xl bg-red-700 px-4 py-3 font-medium text-white";
const etiket = "mt-1 inline-flex rounded-full border-2 border-white px-3 py-0.5 font-bold text-white";
export const IPTAL_ETIKETI = `${etiket} bg-red-700`;
export const LINKLI_ETIKETI = `${etiket} bg-yazi`;
/** Yeri ya da saati kayıttan sonra değişen bilet. */
export const DEGISTI_ETIKETI = LINKLI_ETIKETI;
