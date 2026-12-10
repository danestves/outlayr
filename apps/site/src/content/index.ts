import about from "./about";
import answers from "./answers";
import appUi from "./app-ui";
import blog from "./blog";
import brand from "./brand";
import countries from "./countries";
import demo from "./demo";
import faq from "./faq";
import help from "./help";
import home from "./home";
import horizon from "./horizon";
import invite from "./invite";
import landingClose from "./landing-close";
import landingFeatureScreens from "./landing-feature-screens";
import landingHero from "./landing-hero";
import landingPricing from "./landing-pricing";
import landingSections from "./landing-sections";
import og from "./og";
import open from "./open";
import plaidReturn from "./plaid-return";
import pricing from "./pricing";
import profileJoin from "./profile-join";
import sharedReport from "./shared-report";
import site from "./site";
import story from "./story";
import support from "./support";
import tools from "./tools";

/** The site's English copy by catalog name; every other language lives in src/i18n/<locale>/<name>.json. */
export const ENGLISH = {
    about,
    answers,
    appUi,
    blog,
    brand,
    countries,
    demo,
    faq,
    help,
    home,
    horizon,
    invite,
    "landing-close": landingClose,
    "landing-feature-screens": landingFeatureScreens,
    landingHero,
    landingPricing,
    landingSections,
    og,
    open,
    "plaid-return": plaidReturn,
    pricing,
    profileJoin,
    "shared-report": sharedReport,
    site,
    story,
    support,
    tools,
} as const;
