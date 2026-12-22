import { appManifest } from "@/kit/manifest";
import { SITE } from "@/lib/site";

export const dynamic = "force-static";

export default function manifest() {
  return appManifest("tabsplit", {
    description: SITE.description,
    themeColor: "#ce2f27",
    backgroundColor: "#fffdfb",
    shortcuts: [
      { name: "New group", url: "/app/?new=1" },
      { name: "My groups", url: "/app/" },
    ],
  });
}
