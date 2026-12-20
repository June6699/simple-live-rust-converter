# Simple Live Rust 导入转换器

把 Flutter 版 Simple Live 导出的完整配置包，转换为 Rust 重写版 `simple_live_desktop` 可在“关注 / 观看记录”中导入的 JSON 数组。

## 在线使用

也可以直接打开 <https://show.june6699.top/convert>。转换过程只在浏览器本地执行，不会把配置包上传到服务器。

## 使用方式

### 图形界面

直接双击打开 `index.html`，选择 `SimpleLive_Profile_*.json`，选择关注列表或观看记录，然后下载转换结果。

所有解析和下载都在浏览器本地完成，不会上传原始配置。配置包中的账号、Cookie、WebDAV、同步地址和应用设置不会进入转换结果。

### 命令行

需要 Node.js：

```bash
node convert-cli.js "SimpleLive_Profile.json"
node convert-cli.js "SimpleLive_Profile.json" "favorites.json"
node convert-cli.js "SimpleLive_Profile.json" "history.json" --history
node convert-cli.js "SimpleLive_Profile.json" "keywords.json" --keywords
```

默认输出关注列表；`--history` 输出观看记录，`--keywords` 输出弹幕屏蔽词。

## 转换规则

- 从配置对象的 `followUsers` 或 `histories` 中抽取数组；如果输入本身就是数组，也可以直接处理。
- 按 Rust 端规则只保留 `bilibili`、`huya`、`douyu`、`douyin`。
- 将 `roomId` 转成字符串，并把 `id` 修正为 `siteId_roomId`。
- 清理超长或类型错误的昵称、头像和标签字段，并移除头像 URL 中的查询参数、片段和 URL 用户信息。
- 关注时间无效时不写入 `addTime`；观看记录缺少有效 `updateTime` 时跳过。
- 按 `siteId + roomId` 去重。

## 标签限制

Rust 桌面版当前的数据模型中，一个主播只对应一个分组，标签导入解析也不允许同一个成员同时属于多个标签。因此本工具不会生成第二套标签关系：

- 优先使用 `followUserTags` 中该主播的第一个有效标签；
- 标签关系为空时使用关注记录自带的旧版 `tag`；
- 没有标签时输出为 `全部`；
- 空标签分组没有成员，不会出现在关注数组中。

Flutter 端的多标签关系无法无损迁移到当前 Rust 版本。

## 观看记录

关注和历史是两个独立入口。需要迁移观看记录时，在页面中切换到“观看记录”，或命令行加 `--history`。

## 屏蔽词

屏蔽词从 `danmuShield.keywords` 中提取，输出 Rust 端可导入的字符串数组。

- 自动去重、去除首尾空白，并跳过空词、含控制字符或超过 64 个 UTF-16 单元的词。
- 最多保留 256 个；普通词优先保留，正则格式的词排在普通词之后，再按原顺序截取。
- `/正则表达式/` 只去掉首尾 `/` 分隔符。Rust 端按普通文本子串匹配，不支持正则语法。
- 屏蔽用户、按平台屏蔽的用户关系和屏蔽词预设不会迁移。
