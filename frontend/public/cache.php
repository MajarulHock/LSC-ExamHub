<?php
/**
 * LSC ExamHub - Application-Level JSON File Cache
 * Safe TTL-based caching with SHA-256 keyed filenames.
 */

class LscAppCache {
  private string $cacheDir;

  public function __construct(?string $cacheDir = null) {
    $this->cacheDir = rtrim($cacheDir ?: (sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'lsc_examhub_cache'), DIRECTORY_SEPARATOR);
    if (!is_dir($this->cacheDir)) {
      @mkdir($this->cacheDir, 0750, true);
    }
  }

  private function getFilePath(string $key): string {
    return $this->cacheDir . DIRECTORY_SEPARATOR . hash('sha256', $key) . '.json';
  }

  public function get(string $key, $default = null) {
    $file = $this->getFilePath($key);
    if (!is_file($file)) {
      return $default;
    }

    $raw = @file_get_contents($file);
    if ($raw === false) {
      return $default;
    }

    $payload = json_decode($raw, true);
    if (!is_array($payload) || !isset($payload['expiresAt'])) {
      @unlink($file);
      return $default;
    }

    if ((int) $payload['expiresAt'] > 0 && time() > (int) $payload['expiresAt']) {
      @unlink($file);
      return $default;
    }

    return $payload['value'] ?? $default;
  }

  public function set(string $key, $value, int $ttlSeconds = 300): bool {
    if (!is_dir($this->cacheDir)) {
      @mkdir($this->cacheDir, 0750, true);
    }
    $payload = [
      'key' => $key,
      'createdAt' => time(),
      'expiresAt' => $ttlSeconds > 0 ? (time() + $ttlSeconds) : 0,
      'value' => $value,
    ];
    $encoded = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    if ($encoded === false) {
      return false;
    }
    return @file_put_contents($this->getFilePath($key), $encoded, LOCK_EX) !== false;
  }

  public function delete(string $key): bool {
    $file = $this->getFilePath($key);
    return is_file($file) ? @unlink($file) : true;
  }

  public function flush(): int {
    if (!is_dir($this->cacheDir)) {
      return 0;
    }
    $removed = 0;
    $files = glob($this->cacheDir . DIRECTORY_SEPARATOR . '*.json') ?: [];
    foreach ($files as $f) {
      if (@unlink($f)) {
        $removed++;
      }
    }
    return $removed;
  }

  public function remember(string $key, int $ttlSeconds, callable $callback) {
    $cached = $this->get($key, null);
    if ($cached !== null) {
      return $cached;
    }
    $fresh = $callback();
    $this->set($key, $fresh, $ttlSeconds);
    return $fresh;
  }
}

function lsc_cache(): LscAppCache {
  static $instance = null;
  if ($instance === null) {
    $instance = new LscAppCache();
  }
  return $instance;
}

function lsc_cache_get(string $key, $default = null) {
  return lsc_cache()->get($key, $default);
}

function lsc_cache_set(string $key, $value, int $ttlSeconds = 300): bool {
  return lsc_cache()->set($key, $value, $ttlSeconds);
}

function lsc_cache_delete(string $key): bool {
  return lsc_cache()->delete($key);
}

function lsc_cache_remember(string $key, int $ttlSeconds, callable $callback) {
  return lsc_cache()->remember($key, $ttlSeconds, $callback);
}
