# Image Downloader

A Firefox browser extension that collects images from image search results and downloads them in batches.

**Install from AMO:** https://addons.mozilla.org/en-US/firefox/addon/image-downloader-ferhan/

## Features

- Supports image search results on Google, Bing, Yandex, and DuckDuckGo.
- Download original-size images, visible thumbnails, or both.
- Optionally scroll the page and load more results before collecting images.
- Saves images in a timestamped folder under `Downloads/Images/`.
- Uses the search query to name the download folder.
- Limits collection to 3,000 image URLs per page.

## Installation

### From Mozilla Add-ons (recommended)

Install the signed release directly from AMO:

https://addons.mozilla.org/en-US/firefox/addon/image-downloader-ferhan/

### Temporary installation (for testing)

1. Open `about:debugging` in Firefox.
2. Select **This Firefox**.
3. Select **Load Temporary Add-on...**.
4. Choose the `manifest.json` file from this repository.

Temporary add-ons are removed when Firefox closes. For regular use, install the signed release from AMO.

## Usage

1. Open an image search results page on Google, Bing, Yandex, or DuckDuckGo.
2. Select the Image Downloader toolbar button.
3. Choose original-size images, visible thumbnails, or both.
4. Keep **Scroll the page first** enabled to collect more results, or disable it to scan the current page only.
5. Select **Download images**.

Downloads are saved to a folder such as `Downloads/Images/cats_2026-12-12_15-29/`. If original image URLs are unavailable, the extension falls back to thumbnails when **Original size** is selected.

## Permissions and privacy

The extension requests the `downloads` and `activeTab` permissions. It also runs its content script on the supported search-engine domains to read image results from the active page. Collected image URLs and the search query are used to start browser downloads; this extension does not send them to an external service. The Firefox manifest declares that no data collection is required.

## Compatibility

The manifest targets Firefox 91 and later. Collection depends on the structure of each search engine's pages, which may change over time.
