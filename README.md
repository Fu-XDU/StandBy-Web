<h1 align="center">
  <br>
  <a href="https://github.com/Fu-XDU/StandBy-Web"><img src="https://github.com/Fu-XDU/StandBy-Web/blob/main/web/src/assets/logo.png?raw=true" alt="standby-web" width="200"></a>
  <br>
Standby Web
  <br>
</h1>

<h4 align="center">A minimal Web Clock</a>.</h4>

<p align="center">
<a href="https://dl.circleci.com/status-badge/redirect/circleci/5Q5Wtj99uUSh3smo3BU9Fu/AkAG8p4SHPuRmyxAWrgwwN/tree/main"><img src="https://dl.circleci.com/status-badge/img/circleci/5Q5Wtj99uUSh3smo3BU9Fu/AkAG8p4SHPuRmyxAWrgwwN/tree/main.svg?style=svg&circle-token=CCIPRJ_2fmHaM97dUucEZvqYHdRzV_1f3362ba02bd572b98bf3248bf92f32b297c010e" alt="CircleCI"></a>
<a href="/CONTRIBUTING.md" title="Go to contributions doc"><img src="https://img.shields.io/badge/contributions-welcome-blue" alt="contributions - welcome"></a>
<a href="#license"><img src="https://img.shields.io/badge/License-Apache%202.0-blue.svg" alt="License"></a>
</p>

## Screenshot

|![Float](web/Screenshot/Float.png)|![Numerical](web/Screenshot/Numerical.png)|
| ---- | ---- |
|![Analog](web/Screenshot/Analog.png)|![World](web/Screenshot/World.png)|
|![Weather_Cloud](web/Screenshot/Weather_Cloud.png)|![Weather_Snow](web/Screenshot/Weather_Snow.png)|

## See Also

[Fu-XDU/StandBy: A minimal Clock application for iPhone / iPad and Mac.](https://github.com/Fu-XDU/StandBy)

## Docker

Image: [`fuming/standby_web`](https://hub.docker.com/r/fuming/standby_web)

### Run

```bash
docker run -d --name standby-web -p 1423:1423 --restart unless-stopped fuming/standby_web:latest
```

Then open <http://127.0.0.1:1423/v1/web/>.

Remote config is cached under `/etc/standby-web/remote-store.json` inside the container. Mount that directory if you want it to survive container recreation:

```bash
docker run -d --name standby-web -p 1423:1423 \
  -v standby-web-config:/etc/standby-web \
  --restart unless-stopped fuming/standby_web:latest
```

### docker-compose

```yaml
version: "3.5"
services:
  standby_web:
    image: fuming/standby_web:latest
    container_name: StandBy_Web
    restart: always
    ports:
      - "1423:1423"
    volumes:
      - standby-web-config:/etc/standby-web

volumes:
  standby-web-config:
```

```bash
docker-compose up -d
```

### Tags

| Tag | Description |
|-----|-------------|
| `latest` | Latest build from `main` |
| `<git-sha8>` | Build pinned to the first 8 characters of the git commit |

```bash
docker pull fuming/standby_web:latest
docker pull fuming/standby_web:<git-sha8>
```

### Build locally

```bash
make docker
```

This tags `fuming/standby_web:latest` and `fuming/standby_web:<git-sha8>`.

## Nginx (generic subpath)

The production build uses a relative asset base (`base: './'` in Vite), so you can host the app under any URL prefix. Replace **`YOUR_PREFIX`** in the snippet (e.g. `/standby`, `/clock`) and keep the on-disk layout aligned with the last `try_files` argument.

With **`root`**, put static files under **`<root>/YOUR_PREFIX/`** (example: `root` is `/var/www/html` and prefix is `/clock` → entry file `/var/www/html/clock/index.html`):

```nginx
location ^~ /YOUR_PREFIX {
    root /path/to/parent;
    index index.html index.htm;
    try_files $uri $uri/ /YOUR_PREFIX/index.html;

    location ~* \.(otf|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }
}
```

If you **`proxy_pass`** a prefix to an upstream static host, relative assets still work as long as the browser’s URL matches that prefix; configure SPA fallback to `index.html` on the upstream or gateway as needed.

## Remote config API

The clock page registers a random `deviceId` (stored in browser `localStorage` as `standby_device_id`). Use that id to read or patch **only your own** config. The page syncs from the server on load and every minute.

| Method | Path | Description |
|--------|------|-------------|
| POST | `/v1/remote/register` | Register `deviceId` (done automatically by the page) |
| POST | `/v1/remote/sync` | Full config sync with `updatedAt` |
| GET | `/v1/remote/config?deviceId=&pageId=float` | Read server config |
| PATCH | `/v1/remote/config` | Update **only the fields you send** |
| GET | `/v1/remote/online` | Count devices active in the last 2 hours |

`pageId` for the Float clock is `float`.

### PATCH examples (partial update)

Only brightness:

```bash
curl -X PATCH 'http://127.0.0.1:1423/v1/remote/config' \
  -H 'Content-Type: application/json' \
  -d '{"deviceId":"YOUR_DEVICE_ID","pageId":"float","brightness":0.6}'
```

Color preset index (0–13):

```bash
curl -X PATCH 'http://127.0.0.1:1423/v1/remote/config' \
  -H 'Content-Type: application/json' \
  -d '{"deviceId":"YOUR_DEVICE_ID","pageId":"float","selectedColorIndex":5}'
```

Night mode schedule (ISO date-time strings, two elements):

```bash
curl -X PATCH 'http://127.0.0.1:1423/v1/remote/config' \
  -H 'Content-Type: application/json' \
  -d '{
    "deviceId":"YOUR_DEVICE_ID",
    "pageId":"float",
    "autoNightMode":true,
    "nightModeRange":["2025-01-01T22:00:00.000Z","2025-01-01T07:00:00.000Z"]
  }'
```

Other patchable fields: `autoInvisible`, `invisibleRange`, `invisibleDayEnable`, `invisibleDay` (7 booleans, Sun–Sat).

The response includes the merged full config and a new `updatedAt`; the browser applies it on the next sync.

## Weather

The weather clock uses [QWeather](https://dev.qweather.com/). The API Host and API KEY stay in the browser. Requests go straight to QWeather, not through this server, and they are not part of remote sync.

### Get a key

1. Sign up and sign in at the [QWeather console](https://console.qweather.com/).
2. Create a project under [Projects](https://console.qweather.com/project?lang=zh) and copy the API KEY.
3. Open [Settings](https://console.qweather.com/setting?lang=zh) and copy the API Host assigned to you, for example `abc.qweatherapi.com`.
4. On the project’s API KEY, set the application and API restrictions below, then save.

<img src="web/Screenshot/Qweather_Console_Project_API_KEY.png" alt="QWeather API KEY restrictions" style="zoom: 25%;" />

**Application restriction.** Choose **Website** (网站), not “no restriction”. Enter only the host of the page that will call the API, with no scheme, path, or query. The screenshot allows `dev.flxdu.cn`. A root domain, a subdomain, or a wildcard such as `*.example.com` is fine. Leave the list empty only if every website may use this key.

**API restriction.** Choose **Specified data** and enable the products this clock calls:

| Product | Used for |
|---------|----------|
| GeoAPI | City search |
| Weather forecast (天气预报) | Hourly and daily forecast |
| Minutely precipitation (分钟降水) | Rain in the next two hours |
| Air quality (空气质量) | AQI |
| Astronomy (天文) | Sunrise, sunset, and moon phase |

The screenshot enables these five. Save after confirming the list.

### Use it

1. Long-press the clock, then open Settings from the top-left of the menu.
2. Under Weather, enter the API Host and API KEY and choose Verify. Verification requests Beijing’s hourly forecast once with those credentials.
3. After verification, pick a city. The forecast is cached on this device, and the background and weather text update from it.
4. Units default to metric. Imperial converts temperature, wind speed, and visibility locally to Fahrenheit, mile/h, and miles.
5. Clear stored API information also removes the API Host, API KEY, selected city, and weather cache.

Until the API is set up and a forecast is available, the page shows “未知” and dashes.

### Development note

The weather debug panel is visible in development builds. In production it stays hidden until you open the browser console on the weather page and run:

```js
standbyWeatherDebug()
```

That shows the panel and keeps it across reloads on this browser. Hide it again with `standbyWeatherDebug(false)`.
