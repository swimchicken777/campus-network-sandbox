# 校園網路沙盤

用 3D 校園地圖看懂「網路卡在哪裡」。可以切換情境、拉時間軸、幫每棟大樓限速，看全校順不順。

![體育館活動時，無線 AP 塞車](docs/preview.png)

> **人數、流量、AP 數量、線路和設備位置全部是假資料。** 只有大樓外框和多數樓層數來自 OpenStreetMap。這不是任何學校的官方專案，也不代表真實網路架構。

## 怎麼開

下載後直接點兩下 `index.html`，不用安裝，也不用開伺服器。`classic.html` 是比較樸素的版本。

## 大樓內部

`building.html` 以資訊電機館為範例，可以從整棟、樓層、教室一路點到單台電腦，看網路用量、CPU 和硬碟。外框是真的，**隔間、電腦和數字都是示意**。

![主機房裡的硬碟使用率](docs/building.png)

要接真資料請看 [後端資料格式](docs/後端資料格式.md)。

## 校園模擬可以玩什麼

| 情境 | 看什麼 |
|---|---|
| 平常日 | 不用管也順 |
| 考試週 | 限速是取捨，要犧牲幾棟 |
| 體育館活動 | 卡在無線 AP，限速沒用 |
| 白天大備份 | 限一棟就救回大部分 |

「不順人時」= 網路不順的人數 × 時數，越低越好。目前還沒有 AI，由玩的人自己當網管。

## 檔案

- `sim.js`：流量模擬，瀏覽器和 Node 共用
- `app.js`：3D 畫面（Three.js）
- `building.js`、`data/layout.js`、`config.js`：大樓內部的畫面、版面、設定
- `tools/check-status.js`：檢查後端給的資料格式
- `tools/check-sim.js`：檢查模擬，執行 `node tools/check-sim.js`
- `tools/build-data.js`：從 OpenStreetMap 重新產生地圖資料，要先下載原始檔：

```sh
curl "https://api.openstreetmap.org/api/0.6/map.json?bbox=120.6415,24.1755,120.6530,24.1835" -o data/osm-raw.json
node tools/build-data.js
```

設計原則和成功標準寫在 [原則與目標.md](原則與目標.md)。

## 來源與授權

- 地圖資料 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，`data/campus.js` 依 ODbL 1.0 授權
- [Three.js](https://threejs.org/) r170，MIT，見 `lib/three-LICENSE.txt`
