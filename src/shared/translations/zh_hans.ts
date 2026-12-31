/**
 * The app's text in Simplified Chinese.
 *
 * Each text is listed under its wording in English, which is what the app asks
 * for it by. Text that SpaceEye for the Mac App Store (the SpaceEye-Swift
 * project) has as well is worded the same as it is there.
 *
 * Words in braces, such as `{name}`, are filled in by the app.
 */
export const ZH_HANS = {
    // Buttons used on several pages
    Back: '返回',
    Cancel: '取消',
    Done: '完成',
    Delete: '删除',
    'Try again': '重试',
    Settings: '设置',
    Close: '关闭',
    On: '开',
    Off: '关',

    // Gallery
    'Refresh now': '立即刷新',
    'Views to show': '要显示的视图',
    All: '全部',
    'Full disk': '全盘',
    Regions: '区域',
    Custom: '自定义',
    'Loading the views': '正在加载视图',
    'Unable to load the satellite views': '无法加载卫星视图',
    'No custom views yet': '还没有自定义视图',
    'Crop any full disk view to the part of the Earth you want on your desktop.':
        '将任意全盘视图裁剪为你想在桌面上显示的地球区域。',
    'New view': '新建视图',
    'Nothing to show': '没有可显示的内容',
    'There are no views of this kind right now.': '目前没有这类视图。',
    'Backup image': '备份图像',
    'Couldn’t load': '无法加载',
    'Download the latest image': '下载最新图像',
    'Change or delete this view': '更改或删除此视图',
    'Image details': '图像详细信息',
    'on your desktop': '桌面显示中',
    'scrollable content': '可滚动内容',

    // How the view on the desktop is doing
    'Choose a view for your desktop': '为桌面选择一个视图',
    Live: '实时',
    'Downloading the latest image…': '正在下载最新图像…',
    'Downloading the latest image… {percentage}%': '正在下载最新图像… {percentage}%',
    'next image any moment': '下一张图像即将更新',
    'next image later': '下一张图像稍后更新',
    'next image in about {duration}': '下一张图像约 {duration}后更新',
    'Updated just now': '刚刚更新',
    'Updated {duration} ago': '{duration}前更新',
    '{count} min': '{count} 分钟',
    '{count} hr': '{count} 小时',

    // Details of a view
    'Status:': '状态:',
    Nominal: '正常',
    'Backup mode': '备份模式',
    Failed: '失败',
    'A live image is currently unavailable, so one from a previous day is being shown instead.':
        '目前无法获取实时图像，因此显示的是前一天的图像。',
    'Failed to download the thumbnail (and likely the full sized image) for this view.':
        '无法下载此视图的缩略图（完整尺寸的图像可能也无法下载）。',
    'Image downloaded:': '下载的图像:',
    'Image taken:': '拍摄的图像:',
    'Updates every:': '更新频率:',
    '{count} minutes': '{count} 分钟',

    // Custom views
    'Custom {number}': '自定义 {number}',
    'Custom view of {satellite}': '{satellite} 的自定义视图',
    'New custom view': '新建自定义视图',
    'Edit custom view': '编辑自定义视图',
    Satellite: '卫星',
    'Couldn’t download the image': '无法下载图像',
    'Drag the rectangle to move it, or its handles to resize it.':
        '拖移矩形以移动，或拖移控制点以调整大小。',
    'The wallpaper will be {width} × {height} pixels.': '墙纸将为 {width} × {height} 像素。',
    'Create view': '创建视图',
    'Save changes': '保存更改',
    'Unable to create the custom view. Please try again.': '无法创建自定义视图，请重试。',
    'Unable to save the custom view. Please try again.': '无法保存自定义视图，请重试。',
    'Delete {name}?': '删除“{name}”？',
    'If this view is on your desktop, the wallpaper will go back to the Full Disk view from the same satellite.':
        '如果桌面正在显示此视图，墙纸将恢复为同一卫星的全盘视图。',

    // Settings
    General: '通用',
    'Start at login': '登录时启动',
    'Start with Windows': '随 Windows 启动',
    'Open SpaceEye when you sign in': '登录时打开 SpaceEye',
    'Update automatically': '自动更新',
    'Install new versions in the background': '在后台安装新版本',
    Theme: '主题',
    System: '系统',
    'Use system setting': '使用系统设置',
    Light: '浅色',
    Dark: '深色',
    'Light, dark, or the same as your Mac': '浅色、深色，或与 Mac 保持一致',
    'Light, dark, or the same as Windows': '浅色、深色，或与 Windows 保持一致',
    'Full disk views': '全盘视图',
    'Size on screen': '屏幕上的大小',
    'Size of full disk views': '全盘视图的大小',
    'How much of the screen a full disk view of the Earth takes up. It always stays clear of the menu bar and Dock.':
        '全盘地球视图在屏幕上所占的比例。它始终会避开菜单栏和程序坞。',
    'Full disk size': '全盘视图大小',
    'How much of the screen the Earth fills': '地球在屏幕上所占的比例',
    'Show on': '显示位置',
    'Where to show the wallpaper': '墙纸的显示位置',
    'All displays and desktops': '所有显示器和桌面',
    'All displays': '所有显示器',
    'Only the ones I choose': '仅我选择的',
    'Only the displays I choose': '仅我选择的显示器',
    'Display {number}': '显示器 {number}',
    'Show on {name}': '在“{name}”上显示',
    'Add the desktop you are on now': '添加当前所在的桌面',
    'Show on this desktop': '在此桌面上显示',
    'Only desktops (Spaces) already showing SpaceEye are kept up to date. To add the desktop you are on, pick a view or use the button above. To remove one, give it another wallpaper in System Settings.':
        '只有已在显示 SpaceEye 的桌面（空间）才会保持更新。要添加当前所在的桌面，请选择一个视图或使用上方的按钮。要移除某个桌面，请在“系统设置”中为它设定其他墙纸。',
    'Only desktops already showing SpaceEye are kept up to date. To add the desktop you are on, pick a view or use the button below.':
        '只有已在显示 SpaceEye 的桌面才会保持更新。要添加当前所在的桌面，请选择一个视图或使用下方的按钮。',
    'A display that is turned off keeps the wallpaper it has until you choose another one for it.':
        '已关闭的显示器会保留现有墙纸，直到你为它选择其他墙纸。',
    About: '关于',
    'About SpaceEye': '关于 SpaceEye',
    'Version {version}': '版本 {version}',
    'Version {version} · {license} License · © 2020 Michael Galliers':
        '版本 {version} · {license} 许可证 · © 2020 Michael Galliers',
    Acknowledgements: '致谢',
    'Report a bug': '报告问题',
    'Copyright © 2020 Michael Galliers. {license} License.':
        '版权所有 © 2020 Michael Galliers。{license} 许可证。',
    'Contains modified EUMETSAT Meteosat data {year}.':
        '包含经修改的 EUMETSAT Meteosat 数据 {year}。',
    'Quit SpaceEye': '退出 SpaceEye',

    // First run
    'SpaceEye lives up here, in your menu bar': 'SpaceEye 就在上方的菜单栏中',
    'Your desktop is now live': '你的桌面已实时更新',
    'Welcome to SpaceEye': '欢迎使用 SpaceEye',
    'SpaceEye picked a view of the Earth for your time zone and keeps it up to date in the background. Change it any time.':
        'SpaceEye 已根据你的时区选择了一个地球视图，并会在后台保持更新。你可以随时更改。',
    'Pick a view of the Earth, and SpaceEye keeps it on your desktop, always up to date with the latest image from space.':
        '选择一个地球视图，SpaceEye 会将它显示在你的桌面上，并始终保持为来自太空的最新图像。',
    'Choose another': '选择其他视图',
    'Keep the view live after a restart': '重新启动后继续保持视图更新',
    'Otherwise, install updates from Settings': '否则请在“设置”中安装更新',
    'Keep the icon in view': '让图标保持可见',
    'Windows tucks new icons behind the ^ arrow': 'Windows 会将新图标收在 ^ 箭头后面',
    'Taskbar settings': '任务栏设置',
    'Get Started': '开始使用',
    'Get started': '开始使用',
    'SpaceEye is still running': 'SpaceEye 仍在运行',
    'To open it, click its icon in the taskbar. It may be behind the ^ arrow.':
        '要打开它，请点击任务栏中的图标。图标可能收在 ^ 箭头后面。',

    // Asking for a star on GitHub
    'Enjoying SpaceEye?': '喜欢 SpaceEye 吗？',
    'Give us a star on GitHub to let us know!': '在 GitHub 上给我们加个星标，让我们知道吧！',
    Dismiss: '忽略',
    'Star on GitHub': '在 GitHub 上加星标',
    'Starring…': '正在加星标…',
    'Thanks for the star!': '感谢你的星标！',
    'It really helps SpaceEye grow.': '这对 SpaceEye 的成长很有帮助。',

    // Asking for a rating in the Microsoft Store
    'Rate it in the Microsoft Store to let us know! You need a Microsoft account, and may be asked to sign in.':
        '在 Microsoft Store 中为它评分，让我们知道吧！评分需要 Microsoft 帐户，可能会要求你登录。',
    'Not now': '以后再说',
    'Rate SpaceEye': '为 SpaceEye 评分',

    // Updates
    'Update available': '有可用更新',
    'Settings (update available)': '设置（有可用更新）',
    'SpaceEye {version} is out. The app restarts to install it.':
        'SpaceEye {version} 已发布。应用将重新启动以进行安装。',
    'Downloading SpaceEye {version}…': '正在下载 SpaceEye {version}…',
    'Downloading SpaceEye {version}… {percentage}%': '正在下载 SpaceEye {version}… {percentage}%',
    'SpaceEye is about to restart.': 'SpaceEye 即将重新启动。',
    'SpaceEye {version} couldn’t be installed.': '无法安装 SpaceEye {version}。',
    Install: '安装',
    'Installing…': '正在安装…',
    'SpaceEye has been updated': 'SpaceEye 已更新',
    'You now have version {version}.': '当前版本为 {version}。',
    'What’s new': '新功能'
}

/**
 * Text that is worded differently on Windows, which has its own word for the
 * picture on the desktop: 壁纸, where macOS says 墙纸.
 */
export const ZH_HANS_WINDOWS: Partial<Record<keyof typeof ZH_HANS, string>> = {
    'The wallpaper will be {width} × {height} pixels.': '壁纸将为 {width} × {height} 像素。',
    'If this view is on your desktop, the wallpaper will go back to the Full Disk view from the same satellite.':
        '如果桌面正在显示此视图，壁纸将恢复为同一卫星的全盘视图。',
    'Where to show the wallpaper': '壁纸的显示位置',
    'A display that is turned off keeps the wallpaper it has until you choose another one for it.':
        '已关闭的显示器会保留现有壁纸，直到你为它选择其他壁纸。'
}

/**
 * Names of the views in the satellite config, which come in English.
 */
export const ZH_HANS_VIEW_NAMES: Record<string, string> = {
    Australia: '澳大利亚',
    'Continental US': '美国大陆',
    'East Asia': '东亚',
    Europe: '欧洲',
    'Full Disk': '全盘',
    'Middle East & South Asia': '中东和南亚',
    'Northern Africa': '非洲北部',
    'Northern Pacific': '北太平洋',
    'Northern South America': '南美洲北部',
    'Southeast Asia': '东南亚',
    'Southern Africa': '非洲南部',
    'Southern South America': '南美洲南部',
    'Tropical Atlantic': '热带大西洋',
    'Tropical Pacific': '热带太平洋',
    'US West Coast': '美国西海岸'
}
