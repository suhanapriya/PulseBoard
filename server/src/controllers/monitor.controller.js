import * as monitorService from '../services/monitorService.js';

export async function list(req, res) {
  const monitors = await monitorService.listMonitors(req.user._id);
  res.json({ success: true, data: { monitors } });
}

export async function getOne(req, res) {
  const monitor = await monitorService.getMonitor(req.user._id, req.params.id);
  res.json({ success: true, data: { monitor } });
}

export async function create(req, res) {
  const monitor = await monitorService.createMonitor(req.user._id, req.body);
  res.status(201).json({ success: true, data: { monitor } });
}

export async function update(req, res) {
  const monitor = await monitorService.updateMonitor(req.user._id, req.params.id, req.body);
  res.json({ success: true, data: { monitor } });
}

export async function remove(req, res) {
  await monitorService.deleteMonitor(req.user._id, req.params.id);
  res.json({ success: true, data: null });
}

export async function checkNow(req, res) {
  const { check, monitor } = await monitorService.checkNow(req.user._id, req.params.id);
  res.json({ success: true, data: { check, monitor } });
}

export async function pause(req, res) {
  const monitor = await monitorService.setPaused(req.user._id, req.params.id, true);
  res.json({ success: true, data: { monitor } });
}

export async function resume(req, res) {
  const monitor = await monitorService.setPaused(req.user._id, req.params.id, false);
  res.json({ success: true, data: { monitor } });
}
