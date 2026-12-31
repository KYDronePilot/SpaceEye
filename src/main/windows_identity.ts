/**
 * What the app goes by on Windows, where it was put there by the installer.
 *
 * Windows knows an app by an ID. The installer gives the app's shortcut in the
 * Start menu the one from electron-builder.yml, and with that ID, notifications
 * come from "SpaceEye", with its icon. Without it, they come from the ID that
 * Electron makes up: "electron.app.SpaceEye".
 *
 * Electron also names the entry that starts the app on login after the ID.
 * Versions up to 3.0.2 had the made-up one, so the entry keeps that name.
 * Otherwise, the app would no longer find the entry a user already has, and
 * would add another one next to it.
 *
 * Builds from the Microsoft Store have an ID from their package, and builds
 * that are not packaged must not be taken for the installed app.
 */
import { app } from 'electron'

/**
 * The `appId` in electron-builder.yml.
 */
const APP_ID = 'com.kydronepilot.spaceeye'

const LOGIN_ITEM_NAME = 'electron.app.SpaceEye'

/**
 * Check whether this is a build for the Windows installer.
 *
 * @returns Whether it is
 */
function isInstallerBuild(): boolean {
    return process.platform === 'win32' && process.windowsStore !== true && app.isPackaged
}

/**
 * Tell Windows which app this is.
 *
 * Must be called before the app shows anything.
 */
export function setAppId(): void {
    if (isInstallerBuild()) {
        app.setAppUserModelId(APP_ID)
    }
}

/**
 * Check whether the system starts the app on login. Not for builds from the
 * Microsoft Store, which have their own way.
 *
 * @returns Whether it does
 */
export function isLoginItem(): boolean {
    const { openAtLogin, launchItems } = app.getLoginItemSettings()
    // Electron only looks for an entry named after the ID
    return isInstallerBuild()
        ? launchItems.some(({ name, scope }) => name === LOGIN_ITEM_NAME && scope === 'user')
        : openAtLogin
}

/**
 * Set whether the system starts the app on login. Not for builds from the
 * Microsoft Store, which have their own way.
 *
 * @param shouldStart - Whether it should
 */
export function setLoginItem(shouldStart: boolean): void {
    app.setLoginItemSettings({
        openAtLogin: shouldStart,
        ...(isInstallerBuild() ? { name: LOGIN_ITEM_NAME } : {})
    })
}
