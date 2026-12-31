'use client';

import React from 'react';
import Modal from './Modal';
import BulkUploadPanel from './BulkUploadPanel';

export default function BulkUploadModal({
  isOpen,
  onClose,
  entityType = 'questions',
  allowSectionSwitch = false,
  title,
  existingCount = null,
  itemLabel = 'records',
  fixedDefaults = {},
  contextOptions = {},
  onSuccess,
}) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title || 'Bulk Spreadsheet Upload (Excel / CSV)'}
      maxWidth="max-w-3xl"
    >
      <BulkUploadPanel
        entityType={entityType}
        allowSectionSwitch={allowSectionSwitch}
        existingCount={existingCount}
        itemLabel={itemLabel}
        fixedDefaults={fixedDefaults}
        contextOptions={contextOptions}
        onSuccess={onSuccess}
        onClose={onClose}
      />
    </Modal>
  );
}
