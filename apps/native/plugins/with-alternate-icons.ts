import { existsSync } from "node:fs";
import { cp, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { IOSConfig, withDangerousMod, withXcodeProject } from "expo/config-plugins";
import type { ConfigPlugin } from "expo/config-plugins";

const ALTERNATE_NAMES = "ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES";
const INCLUDE_ALL = "ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS";

const APPICONSET_CONTENTS = JSON.stringify({
    images: [{ filename: "icon.png", idiom: "universal", platform: "ios", size: "1024x1024" }],
    info: { author: "xcode", version: 1 },
});

// `INCLUDE_ALL` is what makes actool emit `CFBundleAlternateIcons`. Nothing writes those keys in source, so a
// missing alternate only shows up as `setAlternateIconName` rejecting the name at runtime.
const withAlternateIcons: ConfigPlugin<{ icons: string[]; images: string[] }> = (config, { icons, images }) => {
    const names = icons.map((icon) => path.basename(icon, ".icon"));
    const imageNames = images.map((image) => path.basename(image, ".png"));

    const withCopiedBundles = withDangerousMod(config, [
        "ios",
        async (dangerousConfig) => {
            const { platformProjectRoot, projectName, projectRoot } = dangerousConfig.modRequest;
            if (!projectName) {
                throw new Error("withAlternateIcons: no iOS project name.");
            }
            const appRoot = path.join(platformProjectRoot, projectName);
            const assetCatalog = path.join(appRoot, "Images.xcassets");
            if (!existsSync(assetCatalog)) {
                throw new Error(
                    `withAlternateIcons: ${assetCatalog} is missing. Expo prebuild creates it; a raster alternate has nowhere to go without it.`
                );
            }
            await Promise.all([
                ...icons.map((icon) =>
                    cp(path.join(projectRoot, icon), path.join(appRoot, path.basename(icon)), {
                        recursive: true,
                    })
                ),
                ...images.map(async (image) => {
                    const set = path.join(assetCatalog, `${path.basename(image, ".png")}.appiconset`);
                    await mkdir(set, { recursive: true });
                    await Promise.all([
                        cp(path.join(projectRoot, image), path.join(set, "icon.png")),
                        writeFile(path.join(set, "Contents.json"), APPICONSET_CONTENTS),
                    ]);
                }),
            ]);
            return dangerousConfig;
        },
    ]);

    return withXcodeProject(withCopiedBundles, (xcodeConfig) => {
        const { projectName } = xcodeConfig.modRequest;
        if (!projectName) {
            throw new Error("withAlternateIcons: no iOS project name.");
        }
        // A `.appiconset` lives inside the catalog build file, so only the `.icon` bundles need a resource entry.
        for (const name of names) {
            IOSConfig.XcodeUtils.addResourceFileToGroup({
                filepath: `${projectName}/${name}.icon`,
                groupName: projectName,
                isBuildFile: true,
                project: xcodeConfig.modResults,
            });
        }
        if (!xcodeConfig.modResults.pbxTargetByName(projectName)) {
            throw new Error(
                `withAlternateIcons: no native target named "${projectName}". Expo prebuild names the app target after the project; update this plugin if that changed.`
            );
        }
        // Target-scoped: project-wide it lands on the widget and intents extensions, and actool fails on these names.
        xcodeConfig.modResults.updateBuildProperty(
            ALTERNATE_NAMES,
            `"${[...names, ...imageNames].join(" ")}"`,
            undefined,
            projectName
        );
        xcodeConfig.modResults.updateBuildProperty(INCLUDE_ALL, "YES", undefined, projectName);
        return xcodeConfig;
    });
};

export default withAlternateIcons;
