/**
 * LSC ExamHub - Progressive Lazy Loading Utility
 * Supports data-src, data-srcset, data-bg images, and iframes via IntersectionObserver.
 */
(function (globalScope) {
  'use strict';

  var SELECTOR = 'img[data-src], img[data-srcset], iframe[data-src], [data-bg]';
  var observerInstance = null;

  function applyMediaSource(el) {
    if (!el || el.dataset.lscLoaded === 'true') return;

    if (el.dataset.srcset) {
      el.setAttribute('srcset', el.dataset.srcset);
      el.removeAttribute('data-srcset');
    }

    if (el.dataset.src) {
      el.setAttribute('src', el.dataset.src);
      el.removeAttribute('data-src');
    }

    if (el.dataset.bg) {
      el.style.backgroundImage = 'url("' + el.dataset.bg.replace(/"/g, '\\"') + '")';
      el.removeAttribute('data-bg');
    }

    if (el.tagName === 'IMG' && !el.hasAttribute('decoding')) {
      el.setAttribute('decoding', 'async');
    }

    el.dataset.lscLoaded = 'true';
    el.classList.add('lsc-lazy-loaded');

    try {
      el.dispatchEvent(new CustomEvent('lsc:lazyloaded', { bubbles: true }));
    } catch (_) {}
  }

  function observeElements() {
    var nodes = document.querySelectorAll(SELECTOR);
    if (!nodes || nodes.length === 0) return;

    if (!('IntersectionObserver' in globalScope)) {
      for (var i = 0; i < nodes.length; i++) {
        applyMediaSource(nodes[i]);
      }
      return;
    }

    if (!observerInstance) {
      observerInstance = new IntersectionObserver(
        function (entries) {
          for (var j = 0; j < entries.length; j++) {
            if (entries[j].isIntersecting || entries[j].intersectionRatio > 0) {
              var target = entries[j].target;
              applyMediaSource(target);
              observerInstance.unobserve(target);
            }
          }
        },
        {
          rootMargin: '200px 0px',
          threshold: 0.01,
        }
      );
    }

    for (var k = 0; k < nodes.length; k++) {
      if (nodes[k].dataset.lscLoaded !== 'true') {
        observerInstance.observe(nodes[k]);
      }
    }
  }

  var api = {
    refresh: observeElements,
    loadElement: applyMediaSource,
  };

  globalScope.LscLazyLoader = api;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', observeElements);
    } else {
      observeElements();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
