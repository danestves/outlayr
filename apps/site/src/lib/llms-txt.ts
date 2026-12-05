import llmsTemplate from "../../content/llms.txt?raw";
import { fillPrices } from "./price-text";

export const llmsTxt = fillPrices(llmsTemplate);
