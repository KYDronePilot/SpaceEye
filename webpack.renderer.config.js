const { merge } = require('webpack-merge')
const HtmlWebpackPlugin = require('html-webpack-plugin')
const ForkTsCheckerWebpackPlugin = require('fork-ts-checker-webpack-plugin')

const baseConfig = require('./webpack.base.config')

// Build for the installed Electron version (major.minor)
const ELECTRON_VERSION = require('electron/package.json').version.replace(/^(\d+\.\d+).*$/, '$1')

module.exports = merge(baseConfig, {
    target: `electron${ELECTRON_VERSION}-renderer`,
    entry: {
        app: './src/renderer/app.tsx'
    },
    module: {
        rules: [
            {
                test: /\.tsx?$/,
                exclude: /node_modules/,
                loader: 'babel-loader',
                options: {
                    cacheDirectory: true,
                    babelrc: false,
                    presets: [
                        ['@babel/preset-env', { targets: { electron: ELECTRON_VERSION } }],
                        '@babel/preset-typescript',
                        '@babel/preset-react'
                    ],
                    plugins: [['@babel/plugin-transform-class-properties', { loose: true }]]
                }
            },
            {
                test: /\.scss$/,
                use: ['style-loader', 'css-loader', 'sass-loader']
            },
            {
                test: /\.css$/,
                use: ['style-loader', 'css-loader']
            },
            {
                test: /\.(woff|woff2|eot|ttf)$/,
                type: 'asset/resource',
                generator: {
                    filename: 'fonts/[name][ext]'
                }
            },
            {
                test: /\.(gif|png|jpe?g|svg)$/,
                type: 'asset/resource'
            },
            // All output '.js' files will have any sourcemaps re-processed by 'source-map-loader'.
            {
                enforce: 'pre',
                test: /\.js$/,
                loader: 'source-map-loader'
            }
        ]
    },
    plugins: [
        new ForkTsCheckerWebpackPlugin(),
        new HtmlWebpackPlugin({
            title: 'SpaceEye'
        })
    ]
})
