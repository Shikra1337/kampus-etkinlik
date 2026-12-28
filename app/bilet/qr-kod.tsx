import { encode } from "uqr";

/** QR'ı sunucuda çizer. Tarayıcıya yalnızca çizim gider, `token` hiçbir dış servise gönderilmez. */
export function QrKod({ token, className }: { token: string; className?: string }) {
  // Okuyucuların kodu bulabilmesi için çevresinde 4 kare beyaz boşluk olmalıdır.
  const { data, size } = encode(token, { ecc: "M", border: 4 });
  const kareler = data.flatMap((satir, y) => satir.map((dolu, x) => (dolu ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return (
    <svg role="img" aria-label="Biletin QR kodu" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className={className}>
      <path fill="#ffffff" d={`M0 0h${size}v${size}h-${size}z`} />
      <path fill="#000000" d={kareler} />
    </svg>
  );
}
