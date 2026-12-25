import { PlusOutlined } from '@ant-design/icons';
import { request } from '@umijs/max';
import {
  Button,
  Drawer,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  message
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import PageBox from '../_components/page-box';

interface Organization {
  id: number;
  name: string;
  display_name?: string | null;
  description?: string | null;
  is_platform: boolean;
  created_at: string;
}

interface Member {
  principal_id: number;
  principal_kind: string;
  principal_name?: string | null;
  principal_display_name?: string | null;
  role?: string | null;
}

interface UserOption {
  id: number;
  username?: string | null;
  full_name?: string | null;
}

interface OrgFormValues {
  name: string;
  display_name?: string;
  description?: string;
}

const ORGS_API = '/organizations';

const Organizations: React.FC = () => {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(false);

  const [form] = Form.useForm<OrgFormValues>();
  const [modal, setModal] = useState<{
    open: boolean;
    editing: Organization | null;
  }>({ open: false, editing: null });

  const [membersOpen, setMembersOpen] = useState(false);
  const [currentOrg, setCurrentOrg] = useState<Organization | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [userOptions, setUserOptions] = useState<UserOption[]>([]);
  const [addMemberForm] = Form.useForm<{
    principal_ids: number[];
    role: string;
  }>();

  const fetchOrgs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await request<{ items: Organization[] }>(ORGS_API, {
        method: 'GET',
        params: { page: 1, perPage: 100 }
      });
      setOrgs(res.items || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrgs();
  }, [fetchOrgs]);

  const openCreate = () => {
    form.resetFields();
    setModal({ open: true, editing: null });
  };

  const openEdit = (org: Organization) => {
    form.setFieldsValue({
      name: org.name,
      display_name: org.display_name || '',
      description: org.description || ''
    });
    setModal({ open: true, editing: org });
  };

  const handleSubmit = async () => {
    const values = await form.validateFields();
    const editing = modal.editing;
    if (editing) {
      await request(`${ORGS_API}/${editing.id}`, {
        method: 'PUT',
        data: {
          display_name: values.display_name || null,
          description: values.description || null
        }
      });
      message.success('组织已更新');
    } else {
      await request(ORGS_API, {
        method: 'POST',
        data: {
          name: values.name,
          display_name: values.display_name || values.name,
          description: values.description || null
        }
      });
      message.success('组织已创建');
    }
    setModal({ open: false, editing: null });
    fetchOrgs();
  };

  const handleDelete = async (org: Organization) => {
    await request(`${ORGS_API}/${org.id}`, { method: 'DELETE' });
    message.success('组织已删除');
    fetchOrgs();
  };

  const fetchMembers = useCallback(async (org: Organization) => {
    setMembersLoading(true);
    try {
      const res = await request<Member[]>(`${ORGS_API}/${org.id}/members`, {
        method: 'GET'
      });
      setMembers(res || []);
    } finally {
      setMembersLoading(false);
    }
  }, []);

  const openMembers = (org: Organization) => {
    setCurrentOrg(org);
    setMembersOpen(true);
    fetchMembers(org);
  };

  const loadUsers = async () => {
    const res = await request<{ items: UserOption[] }>('/user-directory', {
      method: 'GET',
      params: { page: 1, perPage: 100 }
    });
    setUserOptions(res.items || []);
  };

  const openAddMember = () => {
    addMemberForm.resetFields();
    addMemberForm.setFieldsValue({ role: 'member' });
    setAddMemberOpen(true);
    loadUsers();
  };

  const handleAddMember = async () => {
    const values = await addMemberForm.validateFields();
    if (!currentOrg) return;
    await request(`${ORGS_API}/${currentOrg.id}/members`, {
      method: 'POST',
      data: { principal_ids: values.principal_ids, role: values.role }
    });
    message.success('成员已添加');
    setAddMemberOpen(false);
    fetchMembers(currentOrg);
  };

  const handleRoleChange = async (
    org: Organization,
    member: Member,
    role: string
  ) => {
    await request(`${ORGS_API}/${org.id}/members/${member.principal_id}`, {
      method: 'PUT',
      data: { role }
    });
    fetchMembers(org);
  };

  const handleRemoveMember = async (org: Organization, member: Member) => {
    await request(`${ORGS_API}/${org.id}/members/${member.principal_id}`, {
      method: 'DELETE'
    });
    message.success('成员已移除');
    fetchMembers(org);
  };

  const memberIds = new Set(members.map((m) => m.principal_id));

  return (
    <PageBox>
      <Space style={{ marginBottom: 16 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          新建组织
        </Button>
        <Button onClick={fetchOrgs}>刷新</Button>
      </Space>
      <Table<Organization>
        rowKey="id"
        loading={loading}
        dataSource={orgs}
        pagination={false}
        columns={[
          {
            title: '标识',
            dataIndex: 'name',
            render: (name: string, org) => (
              <Space>
                {name}
                {org.is_platform && <Tag color="blue">平台组织</Tag>}
              </Space>
            )
          },
          {
            title: '显示名称',
            dataIndex: 'display_name',
            render: (v?: string | null) => v || '-'
          },
          {
            title: '描述',
            dataIndex: 'description',
            render: (v?: string | null) => v || '-'
          },
          {
            title: '操作',
            key: 'actions',
            render: (_, org) => (
              <Space>
                <Button size="small" onClick={() => openMembers(org)}>
                  成员
                </Button>
                <Button size="small" onClick={() => openEdit(org)}>
                  编辑
                </Button>
                {!org.is_platform && (
                  <Popconfirm
                    title={`确认删除组织 ${org.name}？`}
                    onConfirm={() => handleDelete(org)}
                  >
                    <Button size="small" danger>
                      删除
                    </Button>
                  </Popconfirm>
                )}
              </Space>
            )
          }
        ]}
      />

      <Modal
        open={modal.open}
        title={modal.editing ? '编辑组织' : '新建组织'}
        onOk={handleSubmit}
        onCancel={() => setModal({ open: false, editing: null })}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="name"
            label="标识"
            rules={
              modal.editing
                ? []
                : [
                    { required: true, message: '请输入组织标识' },
                    {
                      pattern: /^[a-z](?:[a-z0-9-]*[a-z0-9])?$/,
                      message: '只能包含小写字母、数字和连字符，以字母开头'
                    }
                  ]
            }
          >
            <Input disabled={!!modal.editing} placeholder="例如 research-lab" />
          </Form.Item>
          <Form.Item name="display_name" label="显示名称">
            <Input placeholder="例如 科研实验室" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        open={membersOpen}
        width={720}
        title={`组织成员 - ${currentOrg?.display_name || currentOrg?.name || ''}`}
        onClose={() => setMembersOpen(false)}
        extra={
          <Button type="primary" onClick={openAddMember}>
            添加成员
          </Button>
        }
      >
        <Table<Member>
          rowKey="principal_id"
          loading={membersLoading}
          dataSource={members}
          pagination={false}
          columns={[
            {
              title: '成员',
              dataIndex: 'principal_name',
              render: (name: string, m) => (
                <Space>
                  {m.principal_display_name || name}
                  <Tag>{m.principal_kind === 'group' ? '用户组' : '用户'}</Tag>
                </Space>
              )
            },
            {
              title: '角色',
              dataIndex: 'role',
              render: (role: string | null, m) => (
                <Select
                  size="small"
                  value={role || 'member'}
                  style={{ width: 110 }}
                  options={[
                    { value: 'owner', label: '所有者' },
                    { value: 'member', label: '成员' }
                  ]}
                  onChange={(v) =>
                    currentOrg && handleRoleChange(currentOrg, m, v)
                  }
                />
              )
            },
            {
              title: '操作',
              key: 'actions',
              render: (_, m) => (
                <Popconfirm
                  title="确认移除该成员？"
                  onConfirm={() =>
                    currentOrg && handleRemoveMember(currentOrg, m)
                  }
                >
                  <Button size="small" danger>
                    移除
                  </Button>
                </Popconfirm>
              )
            }
          ]}
        />
      </Drawer>

      <Modal
        open={addMemberOpen}
        title="添加成员"
        onOk={handleAddMember}
        onCancel={() => setAddMemberOpen(false)}
        destroyOnHidden
      >
        <Form form={addMemberForm} layout="vertical">
          <Form.Item
            name="principal_ids"
            label="用户"
            rules={[{ required: true, message: '请选择用户' }]}
          >
            <Select
              mode="multiple"
              optionFilterProp="label"
              placeholder="选择要加入组织的用户"
              options={userOptions
                .filter((u) => !memberIds.has(u.id))
                .map((u) => ({
                  value: u.id,
                  label: u.full_name || u.username || String(u.id)
                }))}
            />
          </Form.Item>
          <Form.Item name="role" label="角色" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'member', label: '成员' },
                { value: 'owner', label: '所有者' }
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
    </PageBox>
  );
};

export default Organizations;
