/**
 * Module for managing the application config.
 */

import electronLog from 'electron-log'
import Store from 'electron-store'

import {
    CropRegion,
    CustomView,
    getNewCustomViewName,
    getNextCustomViewId
} from '../shared/custom_views'
import {
    DisplayChoice,
    sanitizeDisplayChoices,
    sanitizeTargetMode,
    WallpaperTargetMode
} from '../shared/display_targets'
import { FeedbackState, sanitizeFeedbackState } from '../shared/feedback'
import { sanitizeTheme, ThemeChoice } from '../shared/theme'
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
const FEEDBACK_KEY = 'FEEDBACK'
const THEME_KEY = 'THEME'
const LAST_SEEN_VERSION_KEY = 'LAST_SEEN_VERSION'
const STILL_RUNNING_NOTICE_DUE_KEY = 'STILL_RUNNING_NOTICE_DUE'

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
     * Version of the app that the user knows they have: the one they started out with, or were
     * last told about. Not known for users of version 3.0.2 or earlier, which didn't save it.
     *
     * @returns Version, if known
     */
    public static get lastSeenVersion(): string | undefined {
        return AppConfigStore.store.get(LAST_SEEN_VERSION_KEY) as string | undefined
    }

    public static set lastSeenVersion(value: string | undefined) {
        log.debug('Setting last seen version to:', value)
        AppConfigStore.store.set(LAST_SEEN_VERSION_KEY, value)
    }

    /**
     * Whether the user is still to be told that the app keeps running when its window closes.
     * Only ever the case for users who finished the onboarding in a version that tells them.
     *
     * @returns Whether to tell them the next time the window closes
     */
    public static get isStillRunningNoticeDue(): boolean {
        return AppConfigStore.store.get(STILL_RUNNING_NOTICE_DUE_KEY) === true
    }

    public static set isStillRunningNoticeDue(value: boolean) {
        log.debug('Setting still running notice due to:', value)
        AppConfigStore.store.set(STILL_RUNNING_NOTICE_DUE_KEY, value)
    }

    /**
     * Whether the app is light, dark, or as the system is.
     *
     * @returns Theme
     */
    public static get theme(): ThemeChoice {
        return sanitizeTheme(AppConfigStore.store.get(THEME_KEY))
    }

    public static set theme(value: ThemeChoice) {
        log.debug('Setting theme to:', value)
        AppConfigStore.store.set(THEME_KEY, sanitizeTheme(value))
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
     * What is known about asking the user for feedback: how much they have used the app, and
     * what they have been asked so far.
     *
     * @returns Feedback state
     */
    public static get feedback(): FeedbackState {
        return sanitizeFeedbackState(AppConfigStore.store.get(FEEDBACK_KEY))
    }

    public static set feedback(value: FeedbackState) {
        log.debug('Setting feedback state to:', value)
        AppConfigStore.store.set(FEEDBACK_KEY, sanitizeFeedbackState(value))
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
        const customView: CustomView = {
            id: AppConfigStore.takeCustomViewId(),
            name: getNewCustomViewName(customViews),
            sourceViewId,
            crop
        }
        log.debug('Adding custom view:', customView)
        AppConfigStore.store.set(CUSTOM_VIEWS_KEY, [...customViews, customView])
        return customView
    }

    /**
     * Change what a custom view shows.
     *
     * The view keeps its name and its place among the custom views, but gets a
     * new ID: images are stored by view ID, so this keeps the ones cropped for
     * the old region from being used for the new one.
     *
     * @param viewId - ID of the custom view to change
     * @param sourceViewId - ID of the full disk view to crop
     * @param crop - Region of the full disk view to crop to
     * @returns The changed custom view (with its new ID), if the view exists
     */
    public static updateCustomView(
        viewId: number,
        sourceViewId: number,
        crop: CropRegion
    ): CustomView | undefined {
        const { customViews } = AppConfigStore
        const existing = customViews.find(view => view.id === viewId)
        if (existing === undefined) {
            return undefined
        }
        const customView: CustomView = {
            id: AppConfigStore.takeCustomViewId(),
            name: existing.name,
            sourceViewId,
            crop
        }
        log.debug(`Changing custom view ${viewId} to:`, customView)
        AppConfigStore.store.set(
            CUSTOM_VIEWS_KEY,
            customViews.map(view => (view.id === viewId ? customView : view))
        )
        return customView
    }

    /**
     * Delete a custom view.
     *
     * @param viewId - ID of the custom view to delete
     * @returns The deleted custom view, if the view existed
     */
    public static removeCustomView(viewId: number): CustomView | undefined {
        const { customViews } = AppConfigStore
        const existing = customViews.find(view => view.id === viewId)
        if (existing === undefined) {
            return undefined
        }
        log.debug('Deleting custom view:', existing)
        AppConfigStore.store.set(
            CUSTOM_VIEWS_KEY,
            customViews.filter(view => view.id !== viewId)
        )
        return existing
    }

    /**
     * Get an ID for a custom view that is being created or changed, and make
     * sure it is never given out again.
     *
     * @returns ID no custom view has had before
     */
    private static takeCustomViewId(): number {
        const id = getNextCustomViewId(
            AppConfigStore.customViews,
            AppConfigStore.store.get(NEXT_CUSTOM_VIEW_ID_KEY) as number | undefined
        )
        AppConfigStore.store.set(NEXT_CUSTOM_VIEW_ID_KEY, id + 1)
        return id
    }
}
