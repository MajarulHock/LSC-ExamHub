// ============================================================
// LSC ExamHub - Posts Controller
// ============================================================

const postService = require('./post.service');

async function listActiveAnnouncements(req, res, next) {
  try {
    const items = await postService.listActiveAnnouncements(req.user || null);
    return res.status(200).json({
      success: true,
      data: items,
    });
  } catch (error) {
    next(error);
  }
}

async function uploadAnnouncementImage(req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please select a valid image file (.png, .jpg, .jpeg, .webp).',
      });
    }
    const url = `/uploads/announcements/${req.file.filename}`;
    return res.status(201).json({
      success: true,
      message: 'Announcement image uploaded successfully.',
      data: { url },
    });
  } catch (error) {
    next(error);
  }
}

async function listPosts(req, res, next) {
  try {
    const result = await postService.listPosts(req.query, req.user);
    return res.status(200).json({
      success: true,
      data: result.items,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}

async function createPost(req, res, next) {
  try {
    const post = await postService.createPost(req.body, req.user, req);
    return res.status(201).json({
      success: true,
      message: 'Post published successfully.',
      data: post,
    });
  } catch (error) {
    next(error);
  }
}

async function getPost(req, res, next) {
  try {
    const post = await postService.getPostByIdOrSlug(req.params.id, req.user);
    if (!post) {
      return res.status(404).json({
        success: false,
        message: 'Post not found.',
      });
    }
    return res.status(200).json({
      success: true,
      data: post,
    });
  } catch (error) {
    next(error);
  }
}

async function updatePost(req, res, next) {
  try {
    const post = await postService.updatePost(req.params.id, req.body, req.user, req);
    return res.status(200).json({
      success: true,
      message: 'Post updated successfully.',
      data: post,
    });
  } catch (error) {
    next(error);
  }
}

async function deletePost(req, res, next) {
  try {
    const result = await postService.deletePost(req.params.id, req.user, req);
    return res.status(200).json({
      success: true,
      message: 'Post deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listActiveAnnouncements,
  uploadAnnouncementImage,
  listPosts,
  createPost,
  getPost,
  updatePost,
  deletePost,
};
