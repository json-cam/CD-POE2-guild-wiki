import DefaultTheme from "vitepress/theme";
import { h } from "vue";
import ComingSoon from "./components/ComingSoon.vue";
import Leaderboard from "./components/Leaderboard.vue";
import LinkCard from "./components/LinkCard.vue";
import PatchHistory from "./components/PatchHistory.vue";
import PatchList from "./components/PatchList.vue";
import PdfDoc from "./components/PdfDoc.vue";
import SubmitCharacter from "./components/SubmitCharacter.vue";
import Tabs from "./components/Tabs.vue";
import VideoCard from "./components/VideoCard.vue";

export default {
  extends: DefaultTheme,
  Layout() {
    return h(DefaultTheme.Layout, null, {
      // This specifically overrides the 404 page content
      "not-found": () => h(ComingSoon),
    });
  },
  enhanceApp({ app }) {
    app.component("Leaderboard", Leaderboard);
    app.component("LinkCard", LinkCard);
    app.component("PatchHistory", PatchHistory);
    app.component("PatchList", PatchList);
    app.component("PdfDoc", PdfDoc);
    app.component("SubmitCharacter", SubmitCharacter);
    app.component("Tabs", Tabs);
    app.component("VideoCard", VideoCard);
  },
};
