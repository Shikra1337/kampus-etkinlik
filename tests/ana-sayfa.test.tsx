import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import Home from "../app/page";

test("ana sayfa site adını başlıkta gösterir", () => {
  const html = renderToStaticMarkup(<Home />);

  expect(html).toMatch(/<h1[^>]*>Kampüs Etkinlik<\/h1>/);
});
