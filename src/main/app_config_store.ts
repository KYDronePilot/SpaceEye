/**
 * Module for managing the application config.
 */

import electronLog from 'electron-log'
import Store from 'electron-store'

import { CropRegion, CUSTOM_VIEW_ID_OFFSET, CustomView } from '../shared/custom_views'
import {
    DisplayChoice,
    sanitizeDisplayChoices,
    sanitizeTargetMode,
    WallpaperTargetMode
} from '../shared/display_targets'
import { sanitizeFitScale } from '../shared/wallpaper_layout'

const log = electronLog.scope('app-config-store')

const CURRENT_VIEW_ID_KEY = 'CURRENT_VIEW_ID'
const START_ON_LOGIN_KEY = 'START_ON_LOGIN'
const FIRST_RUN_KEY = 'FIRST_RUN'
const AUTO_UPDATE_KEY = 'AUTO_UPDATE'
const CUSTOM_VIEWS_KEY = 'CUSTOM_VIEWS'
const NEXT_CUSTOM_VIEW_ID_KEY = 'NEXT_CUSTOM_VIEW_ID'
const FULL_DISK_SCALE_KEY = 'FULL_DISK_SCALE'
const WALLPAPER_TARGET_MODE_KEY = 'WALLPAPER_TARGET_MODE'
const DISPLAY_CHOICES_KEY = 'DISPLAY_CHOICES'

export class AppConfigStore {
    private static store = new Store()

    public static get currentViewId(): number | undefined {
        const currentViewId = AppConfigStore.store.get(CURRENT_VIEW_ID_KEY) as number | undefined
        log.debug('Current view ID retrieved:', currentViewId)
        return currentViewId
    }

    public static set currentViewId(value: number | undefined) {
        log.debug('Setting current view ID to:', value)
        AppConfigStore.store.set(CURRENT_VIEW_ID_KEY, value)
    }

    public static get startOnLogin(): boolean | undefined {
        const startOnLogin = AppConfigStore.store.get(START_ON_LOGIN_KEY) as boolean | undefined
        log.debug('Start on login retrieved:', startOnLogin)
        return startOnLogin
    }

    public static set startOnLogin(value: boolean | undefined) {
        log.debug('Setting start on login to:', value)
        AppConfigStore.store.set(START_ON_LOGIN_KEY, value)
    }

    public static get firstRun(): boolean {
        const firstRun = AppConfigStore.store.get(FIRST_RUN_KEY) as boolean | undefined
        log.debug('First run retrieved:', firstRun)
        return firstRun ?? true
    }

    public static set firstRun(value: boolean) {
        log.debug('Setting first run to:', value)
        AppConfigStore.store.set(FIRST_RUN_KEY, value)
    }

    public static get autoUpdate(): boolean {
        const autoUpdate = AppConfigStore.store.get(AUTO_UPDATE_KEY, true) as boolean
        log.debug('Auto update retrieved:', autoUpdate)
        return autoUpdate
    }

    public static set autoUpdate(value: boolean) {
        log.debug('Setting auto update to:', value)
        AppConfigStore.store.set(AUTO_UPDATE_KEY, value)
    }

    /**
     * Size of full disk views on the desktop, as a fraction of the space available to them.
     *
     * @returns Full disk scale
     */
    public static get fullDiskScale(): number {
        return sanitizeFitScale(AppConfigStore.store.get(FULL_DISK_SCALE_KEY))
    }

    public static set fullDiskScale(value: number) {
        log.debug('Setting full disk scale to:', value)
        AppConfigStore.store.set(FULL_DISK_SCALE_KEY, sanitizeFitScale(value))
    }

    /**
     * Whether the wallpaper is set on every display and desktop, or only the ones the user
     * chooses.
     *
     * @returns Wallpaper target mode
     */
    public static get wallpaperTargetMode(): WallpaperTargetMode {
        return sanitizeTargetMode(AppConfigStore.store.get(WALLPAPER_TARGET_MODE_KEY))
    }

    public static set wallpaperTargetMode(value: WallpaperTargetMode) {
        log.debug('Setting wallpaper target mode to:', value)
        AppConfigStore.store.set(WALLPAPER_TARGET_MODE_KEY, value)
    }

    /**
     * Displays the user has turned SpaceEye on or off for, including ones not connected right
     * now.
     *
     * @returns Saved display choices
     */
    public static get displayChoices(): DisplayChoice[] {
        return sanitizeDisplayChoices(AppConfigStore.store.get(DISPLAY_CHOICES_KEY))
    }

    public static set displayChoices(value: DisplayChoice[]) {
        log.debug('Setting display choices to:', value)
        AppConfigStore.store.set(DISPLAY_CHOICES_KEY, value)
    }

    /**
     * Custom views created by the user, in the order they were created.
     *
     * @returns All custom views
     */
    public static get customViews(): CustomView[] {
        return (AppConfigStore.store.get(CUSTOM_VIEWS_KEY) as CustomView[] | undefined) ?? []
    }

    /**
     * Get a custom view by its ID.
     *
     * @param viewId - ID of the custom view
     * @returns Custom view, if one exists with the ID
     */
    public static getCustomViewById(viewId: number): CustomView | undefined {
        return AppConfigStore.customViews.find(view => view.id === viewId)
    }

    /**
     * Create and store a new custom view.
     *
     * @param sourceViewId - ID of the full disk view to crop
     * @param crop - Region of the full disk view to crop to
     * @returns The new custom view
     */
    public static addCustomView(sourceViewId: number, crop: CropRegion): CustomView {
        const { customViews } = AppConfigStore
        // IDs are never reused, so images cropped for an old view can't be mistaken for a new one
        const id = Math.max(
            CUSTOM_VIEW_ID_OFFSET,
            (AppConfigStore.store.get(NEXT_CUSTOM_VIEW_ID_KEY) as number | undefined) ?? 0,
            ...customViews.map(view => view.id + 1)
        )
        const customView: CustomView = {
            id,
            name: `Custom ${id - CUSTOM_VIEW_ID_OFFSET + 1}`,
            sourceViewId,
            crop
        }
        log.debug('Adding custom view:', customView)
        AppConfigStore.store.set(CUSTOM_VIEWS_KEY, [...customViews, customView])
        AppConfigStore.store.set(NEXT_CUSTOM_VIEW_ID_KEY, id + 1)
        return customView
    }
}
